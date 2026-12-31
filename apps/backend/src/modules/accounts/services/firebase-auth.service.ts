import { ulid } from "ulid";
import { ConflictError, ServiceUnavailableError, UnauthorizedError, TooManyRequestsError } from "@amal/errors";
import type { Env } from "../../../types";
import { createOpaqueToken, hashOpaqueToken, signAccessToken } from "./crypto";

type FirebaseClaims = {
  aud?: string; iss?: string; sub?: string; user_id?: string; exp?: number; iat?: number;
  auth_time?: number; email?: string; email_verified?: boolean; name?: string;
};
type FirebaseJwk = JsonWebKey & { kid?: string; use?: string; alg?: string };
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isFirebaseJwk(value: unknown): value is FirebaseJwk {
  return isRecord(value) && typeof value.kty === "string" &&
    (value.kid === undefined || typeof value.kid === "string") &&
    (value.use === undefined || typeof value.use === "string") &&
    (value.alg === undefined || typeof value.alg === "string");
}
type AmalUser = {
  id: string; phone: string | null; email: string | null; display_name: string;
  status: "pending_verification" | "active" | "suspended"; firebase_uid: string | null;
};
type FirebaseAccount = { localId?: string; email?: string; emailVerified?: boolean; disabled?: boolean; validSince?: string };

function isFirebaseClaims(value: Record<string, unknown>): value is FirebaseClaims {
  return (value.aud === undefined || typeof value.aud === "string") &&
    (value.iss === undefined || typeof value.iss === "string") &&
    (value.sub === undefined || typeof value.sub === "string") &&
    (value.user_id === undefined || typeof value.user_id === "string") &&
    (value.exp === undefined || typeof value.exp === "number") &&
    (value.iat === undefined || typeof value.iat === "number") &&
    (value.auth_time === undefined || typeof value.auth_time === "number") &&
    (value.email === undefined || typeof value.email === "string") &&
    (value.email_verified === undefined || typeof value.email_verified === "boolean") &&
    (value.name === undefined || typeof value.name === "string");
}

function isFirebaseAccount(value: unknown): value is FirebaseAccount {
  return isRecord(value) &&
    (value.localId === undefined || typeof value.localId === "string") &&
    (value.email === undefined || typeof value.email === "string") &&
    (value.emailVerified === undefined || typeof value.emailVerified === "boolean") &&
    (value.disabled === undefined || typeof value.disabled === "boolean") &&
    (value.validSince === undefined || (typeof value.validSince === "string" && /^\\d+$/.test(value.validSince) && Number.isSafeInteger(Number(value.validSince))));
}
let jwksCache: { keys: FirebaseJwk[]; expiresAt: number } | null = null;
const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 10;

function decode(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new UnauthorizedError("Malformed Firebase ID token");
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function getKeys(): Promise<FirebaseJwk[]> {
  if (jwksCache && jwksCache.expiresAt > Date.now()) return jwksCache.keys;
  let response: Response;
  try {
    response = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  } catch {
    throw new ServiceUnavailableError("Firebase signing keys are unavailable");
  }
  if (!response.ok) throw new ServiceUnavailableError("Firebase signing keys are unavailable");
  const payload: unknown = await response.json();
  if (!isRecord(payload) || !Array.isArray(payload.keys) || !payload.keys.length ||
      !payload.keys.every(isFirebaseJwk)) throw new ServiceUnavailableError("Firebase signing keys response is invalid");
  const data = { keys: payload.keys };
  const maxAge = Number((response.headers.get("Cache-Control") ?? "").match(/max-age=(\d+)/i)?.[1] ?? 300);
  jwksCache = { keys: data.keys, expiresAt: Date.now() + Math.min(Math.max(maxAge, 60), 3600) * 1000 };
  return data.keys;
}

async function verifyFirebaseIdToken(token: string, projectId: string): Promise<FirebaseClaims> {
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some(part => part.length > 10000)) throw new UnauthorizedError("Invalid Firebase ID token");
  let header: { alg?: string; kid?: string };
  let claims: FirebaseClaims;
  try {
    const parsedHeader: unknown = JSON.parse(new TextDecoder().decode(decode(parts[0])));
    const parsedClaims: unknown = JSON.parse(new TextDecoder().decode(decode(parts[1])));
    if (!isRecord(parsedHeader) || !isRecord(parsedClaims) ||
        typeof parsedHeader.alg !== "string" || typeof parsedHeader.kid !== "string" ||
        !isFirebaseClaims(parsedClaims)) {
      throw new Error("Invalid Firebase token shape");
    }
    header = { alg: parsedHeader.alg, kid: parsedHeader.kid };
    claims = parsedClaims;
  } catch (error) {
    if (error instanceof UnauthorizedError) throw error;
    throw new UnauthorizedError("Malformed Firebase ID token");
  }
  if (header.alg !== "RS256" || !header.kid) throw new UnauthorizedError("Unsupported Firebase ID token");
  let jwk = (await getKeys()).find(key => key.kid === header.kid && key.kty === "RSA" && (!key.use || key.use === "sig"));
  if (!jwk) {
    jwksCache = null;
    jwk = (await getKeys()).find(key => key.kid === header.kid && key.kty === "RSA" && (!key.use || key.use === "sig"));
  }
  if (!jwk) throw new UnauthorizedError("Unknown Firebase signing key");
  const publicKey = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const signature = decode(parts[2]);
  const signatureBuffer = new ArrayBuffer(signature.length);
  new Uint8Array(signatureBuffer).set(signature);
  const signed = new TextEncoder().encode(parts[0] + "." + parts[1]);
  const signedBuffer = new ArrayBuffer(signed.length);
  new Uint8Array(signedBuffer).set(signed);
  if (!await crypto.subtle.verify("RSASSA-PKCS1-v1_5", publicKey, signatureBuffer, signedBuffer)) {
    throw new UnauthorizedError("Invalid Firebase ID token signature");
  }
  const now = Math.floor(Date.now() / 1000);
  if (claims.aud !== projectId || claims.iss !== `https://securetoken.google.com/${projectId}` ||
      !claims.sub || claims.sub.length > 128 || claims.sub !== claims.user_id ||
      !claims.email || claims.email.length > 254 || claims.email_verified !== true ||
      typeof claims.exp !== "number" || !Number.isSafeInteger(claims.exp) || claims.exp <= now || claims.exp - now > 3600 + 60 ||
      typeof claims.iat !== "number" || !Number.isSafeInteger(claims.iat) || claims.iat > now + 60 || claims.iat < now - 3600 - 60 ||
      typeof claims.auth_time !== "number" || !Number.isSafeInteger(claims.auth_time) || claims.auth_time > now + 60 || claims.auth_time < 0) {
    throw new UnauthorizedError("Firebase identity must have a valid, verified email address");
  }
  return claims;
}

async function verifyFirebaseAccountStatus(idToken: string, apiKey: string, claims: FirebaseClaims): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken }),
    });
  } catch {
    throw new ServiceUnavailableError("Firebase account status could not be checked");
  }
  if (!response.ok) {
    if (response.status === 400 || response.status === 401 || response.status === 404) {
      throw new UnauthorizedError("Firebase identity is no longer valid");
    }
    throw new ServiceUnavailableError("Firebase account status could not be checked");
  }
  const payload: unknown = await response.json();
  if (!isRecord(payload) || !Array.isArray(payload.users) || !payload.users.every(isFirebaseAccount)) {
    throw new UnauthorizedError("Firebase account status response is invalid");
  }
  const account = payload.users[0];
  if (!account || account.localId !== claims.sub || account.disabled === true ||
      account.emailVerified !== true || account.email?.trim().toLowerCase() !== claims.email?.trim().toLowerCase()) {
    throw new UnauthorizedError("Firebase account is disabled, unverified, or no longer valid");
  }
  const validSince = Number(account.validSince ?? "0");
  if (validSince > 0 && typeof claims.auth_time === "number" && claims.auth_time < validSince) {
    throw new UnauthorizedError("Firebase session has been revoked; sign in again");
  }
}

export class FirebaseAuthService {
  constructor(private readonly db: D1Database, private readonly env: Env) {}

  private async enforceRateLimit(uid: string, ip: string, now: number): Promise<void> {
    await this.db.prepare("DELETE FROM firebase_auth_attempts WHERE attempted_at < ?").bind(now - 86_400_000).run();
    const result = await this.db.prepare(`
      INSERT INTO firebase_auth_attempts (id, firebase_uid, ip, attempted_at)
      SELECT ?, ?, ?, ?
      WHERE (SELECT COUNT(*) FROM firebase_auth_attempts WHERE firebase_uid = ? AND attempted_at > ?) < ?
        AND (SELECT COUNT(*) FROM firebase_auth_attempts WHERE ip = ? AND attempted_at > ?) < ?
    `).bind(ulid(), uid, ip, now, uid, now - RATE_WINDOW_MS, RATE_LIMIT, ip, now - RATE_WINDOW_MS, RATE_LIMIT).run();
    if ((result.meta?.changes ?? 0) !== 1) throw new TooManyRequestsError("Too many sign-in attempts; try again later");
  }

  async createAmalSession(idToken: string, meta: { ip: string; userAgent: string | null }) {
    const projectId = this.env.FIREBASE_PROJECT_ID?.trim();
    if (!projectId) {
      throw new ServiceUnavailableError("FIREBASE_PROJECT_ID is not configured");
    }
    if (!this.env.FIREBASE_WEB_API_KEY?.trim()) {
      throw new ServiceUnavailableError("FIREBASE_WEB_API_KEY is not configured");
    }
    if (!this.env.JWT_SECRET || this.env.JWT_SECRET.length < 32) {
      throw new ServiceUnavailableError("JWT_SECRET is not configured");
    }
    const claims = await verifyFirebaseIdToken(idToken, projectId);
    await verifyFirebaseAccountStatus(idToken, this.env.FIREBASE_WEB_API_KEY, claims);
    const uid = claims.sub!;
    const email = claims.email!.trim().toLowerCase();
    const now = Date.now();
    await this.enforceRateLimit(uid, meta.ip || "unknown", now);

    const byUid = await this.db.prepare(
      "SELECT id, phone, email, display_name, status, firebase_uid FROM users WHERE firebase_uid = ? LIMIT 1",
    ).bind(uid).first<AmalUser>();
    const byEmail = await this.db.prepare(
      "SELECT id, phone, email, display_name, status, firebase_uid FROM users WHERE LOWER(email) = ? LIMIT 1",
    ).bind(email).first<AmalUser>();
    if (byUid && byEmail && byUid.id !== byEmail.id) {
      throw new ConflictError("The Firebase identity and email belong to different Amal accounts");
    }
    let user = byUid ?? byEmail;
    if (user?.firebase_uid && user.firebase_uid !== uid) {
      throw new ConflictError("This email is already linked to another identity");
    }
    if (user?.status === "suspended") throw new UnauthorizedError("Account is suspended");
    if (user && user.status !== "active") {
      throw new UnauthorizedError("Account must be activated by Amal support before sign-in");
    }

    if (!user) {
      const id = ulid();
      const displayName = claims.name?.trim().slice(0, 120) || email.split("@")[0];
      try {
        await this.db.batch([
          this.db.prepare(
            "INSERT INTO users (id, phone, email, firebase_uid, display_name, status, created_at, updated_at) VALUES (?, NULL, ?, ?, ?, 'active', ?, ?)",
          ).bind(id, email, uid, displayName, now, now),
          this.db.prepare(
            "INSERT INTO user_roles (user_id, role, assigned_at) VALUES (?, 'customer', ?)",
          ).bind(id, now),
        ]);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (/UNIQUE constraint failed/i.test(message)) throw new ConflictError("An account with this email or Firebase identity already exists");
        throw error;
      }
      user = { id, phone: null, email, display_name: displayName, status: "active", firebase_uid: uid };
    } else {
      const linked = await this.db.prepare(
        "UPDATE users SET firebase_uid = ?, email = ?, updated_at = ? WHERE id = ? AND (firebase_uid IS NULL OR firebase_uid = ?)",
      ).bind(uid, email, now, user.id, uid).run();
      if ((linked.meta?.changes ?? 0) !== 1) throw new ConflictError("Unable to securely link this Firebase identity");
      const refreshed = await this.db.prepare(
        "SELECT id, phone, email, display_name, status, firebase_uid FROM users WHERE id = ? LIMIT 1",
      ).bind(user.id).first<AmalUser>();
      if (!refreshed || refreshed.firebase_uid !== uid || refreshed.email !== email || refreshed.status !== "active") {
        throw new ConflictError("The Amal account changed while linking Firebase identity");
      }
      user = refreshed;
    }

    const rolesResult = await this.db.prepare(
      "SELECT role FROM user_roles WHERE user_id = ? ORDER BY role",
    ).bind(user.id).all<{ role: string }>();
    const roles = rolesResult.results.map(row => row.role);
    if (!roles.length) throw new UnauthorizedError("Account has no assigned role");

    const refreshToken = createOpaqueToken();
    const refreshHash = await hashOpaqueToken(refreshToken);
    const sessionId = ulid();
    const access = await signAccessToken(user.id, roles, this.env.JWT_SECRET, now, sessionId);
    await this.db.prepare(
      "INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, created_at, last_used_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind(sessionId, user.id, refreshHash, now + SESSION_TTL, now, now, meta.ip, meta.userAgent).run();

    return {
      accessToken: access.token, refreshToken, tokenType: "Bearer" as const, expiresIn: access.expiresIn,
      user: { id: user.id, phone: user.phone, displayName: user.display_name, roles },
    };
  }
}
