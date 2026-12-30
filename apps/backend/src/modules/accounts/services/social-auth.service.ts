import { ConflictError, ServiceUnavailableError, TooManyRequestsError, UnauthorizedError } from "@amal/errors";
import { verifyGoogleCredential } from "./google-auth.provider";
import { verifyFacebookCredential } from "./facebook-auth.provider";
import type { Provider } from "./social-auth.types";
import { ulid } from "ulid";
import { AccountsRepository } from "../repositories/accounts.repository";
import type { Env } from "../../../types";
import { createOpaqueToken, hashOpaqueToken, signAccessToken } from "./crypto";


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
