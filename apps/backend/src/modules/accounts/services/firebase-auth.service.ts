import { ulid } from "ulid";
import { ConflictError, ServiceUnavailableError, UnauthorizedError } from "@amal/errors";
import type { Env } from "../../../types";
import { createOpaqueToken, hashOpaqueToken, signAccessToken } from "./crypto";

type FirebaseClaims = {
  aud?: string; iss?: string; sub?: string; user_id?: string; exp?: number; iat?: number;
  auth_time?: number; email?: string; email_verified?: boolean; name?: string;
  firebase?: { sign_in_provider?: string };
};
type FirebaseJwk = JsonWebKey & { kid?: string; use?: string };
let jwksCache: { keys: FirebaseJwk[]; expiresAt: number } | null = null;
const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;

function decode(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function getKeys(): Promise<FirebaseJwk[]> {
  if (jwksCache && jwksCache.expiresAt > Date.now()) return jwksCache.keys;
  const response = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  if (!response.ok) throw new ServiceUnavailableError("Firebase signing keys are unavailable");
  const data = await response.json() as { keys?: FirebaseJwk[] };
  if (!data.keys?.length) throw new ServiceUnavailableError("Firebase signing keys response is invalid");
  const maxAge = Number((response.headers.get("Cache-Control") ?? "").match(/max-age=(\\d+)/i)?.[1] ?? 300);
  jwksCache = { keys: data.keys, expiresAt: Date.now() + Math.min(Math.max(maxAge, 60), 3600) * 1000 };
  return data.keys;
}

async function verifyFirebaseIdToken(token: string, projectId: string): Promise<FirebaseClaims> {
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some(part => part.length > 10000)) throw new UnauthorizedError("Invalid Firebase ID token");
  let header: { alg?: string; kid?: string };
  let claims: FirebaseClaims;
  try {
    header = JSON.parse(new TextDecoder().decode(decode(parts[0])));
    claims = JSON.parse(new TextDecoder().decode(decode(parts[1])));
  } catch { throw new UnauthorizedError("Malformed Firebase ID token"); }
  if (header.alg !== "RS256" || !header.kid) throw new UnauthorizedError("Unsupported Firebase ID token");
  let jwk = (await getKeys()).find(key => key.kid === header.kid && key.kty === "RSA");
  if (!jwk) {
    jwksCache = null;
    jwk = (await getKeys()).find(key => key.kid === header.kid && key.kty === "RSA");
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
      !claims.email || claims.email_verified !== true ||
      typeof claims.exp !== "number" || claims.exp <= now ||
      typeof claims.iat !== "number" || claims.iat > now + 60 ||
      typeof claims.auth_time !== "number" || claims.auth_time > now + 60) {
    throw new UnauthorizedError("Firebase identity must have a verified email address");
  }
  return claims;
}

export class FirebaseAuthService {
  constructor(private readonly db: D1Database, private readonly env: Env) {}

  async createAmalSession(idToken: string, meta: { ip: string; userAgent: string | null }) {
    const projectId = "amal-production-518812";
    const claims = await verifyFirebaseIdToken(idToken, projectId);
    const uid = claims.sub!;
    const email = claims.email!.trim().toLowerCase();
    const now = Date.now();

    let user = await this.db.prepare(
      "SELECT id, phone, email, display_name, status, firebase_uid FROM users WHERE firebase_uid = ? OR email = ? LIMIT 1",
    ).bind(uid, email).first<{ id: string; phone: string | null; email: string | null; display_name: string; status: string; firebase_uid: string | null }>();

    if (user?.firebase_uid && user.firebase_uid !== uid) {
      throw new ConflictError("This email is already linked to another identity");
    }
    if (user?.status === "suspended") throw new UnauthorizedError("Account is suspended");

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
        if (/UNIQUE constraint failed/i.test(message)) throw new ConflictError("An account with this email already exists");
        throw error;
      }
      user = { id, phone: null, email, display_name: displayName, status: "active", firebase_uid: uid };
    } else {
      await this.db.prepare(
        "UPDATE users SET firebase_uid = ?, email = ?, status = 'active', updated_at = ? WHERE id = ? AND (firebase_uid IS NULL OR firebase_uid = ?)",
      ).bind(uid, email, now, user.id, uid).run();
    }

    const rolesResult = await this.db.prepare(
      "SELECT role FROM user_roles WHERE user_id = ? ORDER BY role",
    ).bind(user.id).all<{ role: string }>();
    const roles = rolesResult.results.map(row => row.role);
    if (!roles.length) throw new UnauthorizedError("Account has no assigned role");

    const refreshToken = createOpaqueToken();
    const refreshHash = await hashOpaqueToken(refreshToken);
    await this.db.prepare(
      "INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, created_at, last_used_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind(ulid(), user.id, refreshHash, now + SESSION_TTL, now, now, meta.ip, meta.userAgent).run();

    if (!this.env.JWT_SECRET || this.env.JWT_SECRET.length < 32) {
      throw new ServiceUnavailableError("JWT_SECRET is not configured");
    }
    const access = await signAccessToken(user.id, roles, this.env.JWT_SECRET, now);
    return {
      accessToken: access.token, refreshToken, tokenType: "Bearer" as const, expiresIn: access.expiresIn,
      user: { id: user.id, phone: user.phone, displayName: user.display_name, roles },
    };
  }
}
