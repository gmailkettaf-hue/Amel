import { ConflictError, ServiceUnavailableError, TooManyRequestsError, UnauthorizedError } from "@amal/errors";
import { ulid } from "ulid";
import { AccountsRepository } from "../repositories/accounts.repository";
import type { Env } from "../../../types";
import { createOpaqueToken, hashOpaqueToken, signAccessToken } from "./crypto";

type Provider = "google" | "facebook";

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
type PublicRole = "customer" | "artisan";

interface VerifiedIdentity {
  provider: Provider;
  subject: string;
  email: string | null;
  displayName: string;
}

interface SocialAuthInput {
  provider: Provider;
  credential: string;
  nonce: string;
  roles: PublicRole[];
}

interface RequestMeta {
  ip: string;
  userAgent: string | null;
}

interface UserRow {
  id: string;
  phone: string | null;
  email: string | null;
  display_name: string;
  status: "active" | "suspended" | "pending_verification";
}

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SOCIAL_AUTH_RATE_WINDOW_MS = 15 * 60 * 1000;
const SOCIAL_AUTH_RATE_LIMIT = 10;

function assertAuthConfig(env: Env): void {
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) {
    throw new ServiceUnavailableError("JWT_SECRET must contain at least 32 characters");
  }
}

type GoogleJwk = JsonWebKey & { kid?: string; use?: string };
let googleJwksCache: { keys: GoogleJwk[]; expiresAt: number } | null = null;

function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

async function getGoogleJwks(): Promise<GoogleJwk[]> {
  if (googleJwksCache && googleJwksCache.expiresAt > Date.now()) return googleJwksCache.keys;
  const response = await fetch("https://www.googleapis.com/oauth2/v3/certs");
  if (!response.ok) throw new ServiceUnavailableError("Google signing keys are unavailable");
  const body = await response.json() as { keys?: GoogleJwk[] };
  if (!Array.isArray(body.keys) || !body.keys.length) {
    throw new ServiceUnavailableError("Google signing keys response is invalid");
  }
  const cacheControl = response.headers.get("Cache-Control") ?? "";
  const maxAge = Number(cacheControl.match(/max-age=(\d+)/i)?.[1] ?? 300);
  googleJwksCache = { keys: body.keys, expiresAt: Date.now() + Math.min(Math.max(maxAge, 60), 3600) * 1000 };
  return body.keys;
}

async function verifyGoogleCredential(token: string, expectedNonce: string, env: Env): Promise<VerifiedIdentity> {
  if (!env.GOOGLE_CLIENT_ID) throw new ServiceUnavailableError("Google sign-in is not configured");
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0].length > 2048 || parts[1].length > 8192 || parts[2].length > 2048) {
    throw new UnauthorizedError("Invalid Google credential");
  }
  let header: { alg?: string; kid?: string };
  let claims: {
    aud?: string | string[]; azp?: string; iss?: string; sub?: string; email?: string;
    email_verified?: boolean; name?: string; exp?: number; iat?: number; nonce?: string;
  };
  try {
    header = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[0])));
    claims = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[1])));
  } catch {
    throw new UnauthorizedError("Malformed Google credential");
  }
  if (header.alg !== "RS256" || !header.kid) throw new UnauthorizedError("Unsupported Google credential signature");
  const signatureBytes = decodeBase64Url(parts[2]);
  const signatureBuffer = new ArrayBuffer(signatureBytes.byteLength);
  new Uint8Array(signatureBuffer).set(signatureBytes);
  const signedBytes = new TextEncoder().encode(parts[0] + "." + parts[1]);
  const signedBuffer = new ArrayBuffer(signedBytes.byteLength);
  new Uint8Array(signedBuffer).set(signedBytes);
  const jwk = (await getGoogleJwks()).find(key => key.kid === header.kid && key.kty === "RSA" && key.use === "sig");
  if (!jwk) {
    googleJwksCache = null;
    const refreshed = await getGoogleJwks();
    const replacement = refreshed.find(key => key.kid === header.kid && key.kty === "RSA" && key.use === "sig");
    if (!replacement) throw new UnauthorizedError("Unknown Google signing key");
    const publicKey = await crypto.subtle.importKey("jwk", replacement, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", publicKey, signatureBuffer, signedBuffer);
    if (!valid) throw new UnauthorizedError("Invalid Google credential signature");
  } else {
    const publicKey = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", publicKey, signatureBuffer, signedBuffer);
    if (!valid) throw new UnauthorizedError("Invalid Google credential signature");
  }
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  const now = Math.floor(Date.now() / 1000);
  if (!audiences.includes(env.GOOGLE_CLIENT_ID) ||
      (audiences.length > 1 && claims.azp !== env.GOOGLE_CLIENT_ID) ||
      (claims.azp !== undefined && claims.azp !== env.GOOGLE_CLIENT_ID) ||
      !["accounts.google.com", "https://accounts.google.com"].includes(claims.iss ?? "") ||
      !claims.sub || !claims.email || claims.email_verified !== true ||
      !Number.isFinite(claims.exp) || claims.exp! <= now ||
      !Number.isFinite(claims.iat) || claims.iat! > now + 60 ||
      claims.iat! < now - 3600 ||
      !expectedNonce || claims.nonce !== expectedNonce) {
    throw new UnauthorizedError("Google credential failed verification");
  }
  return {
    provider: "google",
    subject: claims.sub,
    email: claims.email.trim().toLowerCase(),
    displayName: claims.name?.trim() || claims.email.split("@")[0],
  };
}

async function verifyFacebookCredential(token: string, env: Env): Promise<VerifiedIdentity> {
  if (!env.FACEBOOK_APP_ID || !env.FACEBOOK_APP_SECRET) {
    throw new ServiceUnavailableError("Facebook sign-in is not configured");
  }
  const appToken = `${env.FACEBOOK_APP_ID}|${env.FACEBOOK_APP_SECRET}`;
  const debugUrl = new URL("https://graph.facebook.com/debug_token");
  debugUrl.searchParams.set("input_token", token);
  debugUrl.searchParams.set("access_token", appToken);
  const debugResponse = await fetch(debugUrl);
  if (!debugResponse.ok) throw new UnauthorizedError("Invalid Facebook credential");
  const debug = await debugResponse.json() as {
    data?: { app_id?: string; user_id?: string; is_valid?: boolean; expires_at?: number };
  };
  const data = debug.data;
  if (!data?.is_valid || data.app_id !== env.FACEBOOK_APP_ID || !data.user_id ||
      (data.expires_at !== undefined && data.expires_at > 0 && data.expires_at * 1000 <= Date.now())) {
    throw new UnauthorizedError("Facebook credential failed verification");
  }

  const meUrl = new URL("https://graph.facebook.com/me");
  meUrl.searchParams.set("fields", "id,name,email");
  meUrl.searchParams.set("access_token", token);
  const meResponse = await fetch(meUrl);
  if (!meResponse.ok) throw new UnauthorizedError("Unable to verify Facebook profile");
  const profile = await meResponse.json() as { id?: string; name?: string; email?: string };
  if (!profile.id || profile.id !== data.user_id) throw new UnauthorizedError("Facebook identity mismatch");
  return {
    provider: "facebook",
    subject: profile.id,
    email: profile.email?.trim().toLowerCase() || null,
    displayName: profile.name?.trim() || "مستخدم أمال",
  };
}

export class SocialAuthService {
  constructor(private readonly db: D1Database, private readonly env: Env) {}

  private async enforceRateLimit(provider: Provider, action: "challenge" | "authenticate", ip: string): Promise<void> {
    const now = Date.now();
    const windowStartedAt = Math.floor(now / SOCIAL_AUTH_RATE_WINDOW_MS) * SOCIAL_AUTH_RATE_WINDOW_MS;
    const bucketKey = await sha256Hex(`social-auth:${action}:${provider}:${ip || "unknown"}`);
    const bucket = await this.db.prepare(`
      INSERT INTO social_auth_rate_limits (bucket_key, window_started_at, request_count)
      VALUES (?, ?, 1)
      ON CONFLICT(bucket_key) DO UPDATE SET
        window_started_at = excluded.window_started_at,
        request_count = CASE
          WHEN social_auth_rate_limits.window_started_at = excluded.window_started_at
          THEN social_auth_rate_limits.request_count + 1
          ELSE 1
        END
      RETURNING request_count
    `).bind(bucketKey, windowStartedAt).first<{ request_count: number }>();
    if (!bucket || bucket.request_count > SOCIAL_AUTH_RATE_LIMIT) {
      throw new TooManyRequestsError("Too many social sign-in attempts. Try again in 15 minutes.");
    }
    // Bound storage growth from clients rotating source IPs.
    await this.db.prepare(
      "DELETE FROM social_auth_rate_limits WHERE window_started_at < ?",
    ).bind(now - 24 * 60 * 60 * 1000).run();
  }

  async issueChallenge(provider: Provider, meta: RequestMeta): Promise<{ nonce: string; expiresAt: number }> {
    await this.enforceRateLimit(provider, "challenge", meta.ip);
    const random = new Uint8Array(32);
    crypto.getRandomValues(random);
    const nonce = encodeBase64Url(random);
    const now = Date.now();
    const expiresAt = now + 5 * 60 * 1000;
    await this.db.batch([
      this.db.prepare(
        "INSERT INTO social_auth_nonces (nonce_hash, provider, expires_at, created_at) VALUES (?, ?, ?, ?)",
      ).bind(await sha256Hex(nonce), provider, expiresAt, now),
      this.db.prepare(
        "DELETE FROM social_auth_nonces WHERE expires_at <= ? OR consumed_at IS NOT NULL",
      ).bind(now),
    ]);
    return { nonce, expiresAt };
  }

  async authenticateWithChallenge(input: SocialAuthInput, meta: RequestMeta) {
    await this.enforceRateLimit(input.provider, "authenticate", meta.ip);
    const now = Date.now();
    const consumed = await this.db.prepare(
      "UPDATE social_auth_nonces SET consumed_at = ? WHERE nonce_hash = ? AND provider = ? AND consumed_at IS NULL AND expires_at > ? RETURNING nonce_hash",
    ).bind(now, await sha256Hex(input.nonce), input.provider, now).first<{ nonce_hash: string }>();
    if (!consumed) throw new UnauthorizedError("Social sign-in challenge is invalid, expired, or already used");
    return this.authenticate(input, meta);
  }

  private async authenticate(input: SocialAuthInput, meta: RequestMeta) {
    assertAuthConfig(this.env);
    if (!input.credential || input.credential.length > 8192) {
      throw new UnauthorizedError("Invalid social credential");
    }

    const identity = input.provider === "google"
      ? await verifyGoogleCredential(input.credential, input.nonce, this.env)
      : await verifyFacebookCredential(input.credential, this.env);
    const now = Date.now();

    let user = await this.db.prepare(`
      SELECT u.id, u.phone, u.email, u.display_name, u.status
      FROM user_identities i INNER JOIN users u ON u.id = i.user_id
      WHERE i.provider = ? AND i.provider_subject = ? LIMIT 1
    `).bind(identity.provider, identity.subject).first<UserRow>();

    if (!user && identity.provider === "google" && identity.email &&
        this.env.OWNER_BOOTSTRAP_EMAIL &&
        identity.email === this.env.OWNER_BOOTSTRAP_EMAIL.trim().toLowerCase()) {
      // A legacy owner account is linkable only when the database's one-time
      // bootstrap lock, audit record, and super-admin role all identify the
      // same active account. Email equality alone never authorizes account linking.
      const owner = await this.db.prepare(`
        SELECT u.id, u.phone, u.email, u.display_name, u.status
        FROM users u
        INNER JOIN owner_bootstrap_lock l ON l.owner_user_id = u.id AND l.singleton = 1
        INNER JOIN owner_bootstrap_audit a ON a.owner_user_id = u.id
          AND a.id IN ('owner-bootstrap-social-v1', 'owner-bootstrap-v1')
          AND a.action = 'owner_promoted'
        INNER JOIN user_roles r ON r.user_id = u.id AND r.role = 'super_admin'
        WHERE u.email = ? AND u.status = 'active'
        LIMIT 1
      `).bind(identity.email).first<UserRow>();

      if (owner) {
        const linked = await this.db.prepare(`
          INSERT INTO user_identities
            (id, user_id, provider, provider_subject, email, created_at, last_login_at)
          SELECT ?, u.id, 'google', ?, ?, ?, ?
          FROM users u
          WHERE u.id = ? AND u.email = ? AND u.status = 'active'
            AND EXISTS (
              SELECT 1 FROM owner_bootstrap_lock l
              WHERE l.singleton = 1 AND l.owner_user_id = u.id
            )
            AND EXISTS (
              SELECT 1 FROM owner_bootstrap_audit a
              WHERE a.id IN ('owner-bootstrap-social-v1', 'owner-bootstrap-v1')
                AND a.owner_user_id = u.id AND a.action = 'owner_promoted'
            )
            AND EXISTS (
              SELECT 1 FROM user_roles r
              WHERE r.user_id = u.id AND r.role = 'super_admin'
            )
            AND NOT EXISTS (
              SELECT 1 FROM user_identities i
              WHERE i.user_id = u.id AND i.provider = 'google'
            )
        `).bind(
          ulid(), identity.subject, identity.email, now, now, owner.id, identity.email,
        ).run();
        if (linked.meta.changes !== 1) {
          throw new ConflictError("The configured owner identity is already linked or cannot be linked");
        }
        user = owner;
      }
    }

    if (!user) {
      if (identity.provider !== "google" && identity.email && this.env.OWNER_BOOTSTRAP_EMAIL &&
          identity.email === this.env.OWNER_BOOTSTRAP_EMAIL.trim().toLowerCase()) {
        throw new ConflictError("The configured owner must sign in with Google");
      }
      if (identity.email) {
        const emailOwner = await this.db.prepare(
          "SELECT id FROM users WHERE email = ? LIMIT 1",
        ).bind(identity.email).first<{ id: string }>();
        if (emailOwner) {
          throw new ConflictError("This email is already linked to another sign-in method. Contact support to link accounts.");
        }
      }

      const userId = ulid();
      const statements = [
        this.db.prepare(`
          INSERT INTO users (id, phone_legacy, phone, email, display_name, status, created_at, updated_at)
          VALUES (?, ?, NULL, ?, ?, 'active', ?, ?)
        `).bind(userId, `legacy-social:${userId}`, identity.email, identity.displayName, now, now),
        this.db.prepare(`
          INSERT INTO user_identities
            (id, user_id, provider, provider_subject, email, created_at, last_login_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).bind(ulid(), userId, identity.provider, identity.subject, identity.email, now, now),
        ...input.roles.map(role => this.db.prepare(
          "INSERT INTO user_roles (user_id, role, assigned_at) VALUES (?, ?, ?)",
        ).bind(userId, role, now)),
      ];
      await this.db.batch(statements);
      user = {
        id: userId, phone: null, email: identity.email,
        display_name: identity.displayName, status: "active",
      };
    } else {
      if (user.status !== "active") throw new UnauthorizedError("This account is not active");
      await this.db.batch([
        this.db.prepare(
          "UPDATE user_identities SET last_login_at = ? WHERE provider = ? AND provider_subject = ?",
        ).bind(now, identity.provider, identity.subject),
        ...input.roles.map(role => this.db.prepare(
          "INSERT OR IGNORE INTO user_roles (user_id, role, assigned_at) VALUES (?, ?, ?)",
        ).bind(user!.id, role, now)),
      ]);
    }

    // The preconfigured owner identity is promoted only after Google has verified the email.
    if (identity.provider === "google" && identity.email && this.env.OWNER_BOOTSTRAP_EMAIL &&
        identity.email === this.env.OWNER_BOOTSTRAP_EMAIL.trim().toLowerCase()) {
      await new AccountsRepository(this.db).ensureOwnerRoleByVerifiedEmail(user.id, identity.email);
    }

    const roleRows = await this.db.prepare(
      "SELECT role FROM user_roles WHERE user_id = ? ORDER BY role",
    ).bind(user.id).all<{ role: string }>();
    const roles = roleRows.results.map(row => row.role);
    if (!roles.length) throw new UnauthorizedError("Account has no assigned role");

    const refreshToken = createOpaqueToken();
    const sessionId = ulid();
    await this.db.prepare(`
      INSERT INTO sessions
        (id, user_id, refresh_token_hash, expires_at, created_at, last_used_at, ip, user_agent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      sessionId, user.id, await hashOpaqueToken(refreshToken), now + SESSION_TTL_MS,
      now, now, meta.ip, meta.userAgent,
    ).run();

    const access = await signAccessToken(user.id, roles, this.env.JWT_SECRET, now, sessionId);
    return {
      accessToken: access.token,
      refreshToken,
      tokenType: "Bearer" as const,
      expiresIn: access.expiresIn,
      user: {
        id: user.id,
        phone: user.phone,
        email: user.email,
        displayName: user.display_name,
        roles,
      },
    };
  }
}
