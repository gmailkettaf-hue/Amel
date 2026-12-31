import { ServiceUnavailableError, UnauthorizedError } from "@amal/errors";
import type { Env } from "../../../types";

export type Provider = "google" | "facebook";

export function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
export interface VerifiedIdentity {
  provider: Provider;
  subject: string;
  email: string | null;
  displayName: string;
}
type GoogleJwk = JsonWebKey & { kid?: string; use?: string };
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isGoogleJwk(value: unknown): value is GoogleJwk {
  return isRecord(value) && typeof value.kty === "string" &&
    (value.kid === undefined || typeof value.kid === "string") &&
    (value.use === undefined || typeof value.use === "string");
}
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
  const body: unknown = await response.json();
  if (!isRecord(body) || !Array.isArray(body.keys) || !body.keys.length || !body.keys.every(isGoogleJwk)) {
    throw new ServiceUnavailableError("Google signing keys response is invalid");
  }
  const cacheControl = response.headers.get("Cache-Control") ?? "";
  const maxAge = Number(cacheControl.match(/max-age=(\d+)/i)?.[1] ?? 300);
  googleJwksCache = { keys: body.keys, expiresAt: Date.now() + Math.min(Math.max(maxAge, 60), 3600) * 1000 };
  return body.keys;
}

export async function verifyGoogleCredential(token: string, expectedNonce: string, env: Env): Promise<VerifiedIdentity> {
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
    const parsedHeader: unknown = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[0])));
    const parsedClaims: unknown = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[1])));
    if (!isRecord(parsedHeader) || !isRecord(parsedClaims) ||
        typeof parsedHeader.alg !== "string" || typeof parsedHeader.kid !== "string" ||
        (parsedClaims.aud !== undefined && typeof parsedClaims.aud !== "string" &&
          (!Array.isArray(parsedClaims.aud) || !parsedClaims.aud.every(value => typeof value === "string"))) ||
        (parsedClaims.azp !== undefined && typeof parsedClaims.azp !== "string") ||
        (parsedClaims.iss !== undefined && typeof parsedClaims.iss !== "string") ||
        (parsedClaims.sub !== undefined && typeof parsedClaims.sub !== "string") ||
        (parsedClaims.email !== undefined && typeof parsedClaims.email !== "string") ||
        (parsedClaims.email_verified !== undefined && typeof parsedClaims.email_verified !== "boolean") ||
        (parsedClaims.exp !== undefined && typeof parsedClaims.exp !== "number") ||
        (parsedClaims.iat !== undefined && typeof parsedClaims.iat !== "number") ||
        (parsedClaims.nonce !== undefined && typeof parsedClaims.nonce !== "string")) {
      throw new Error("Invalid Google token shape");
    }
    header = { alg: parsedHeader.alg, kid: parsedHeader.kid };
    claims = parsedClaims as typeof claims;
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

export async function verifyFacebookCredential(token: string, env: Env): Promise<VerifiedIdentity> {
  if (!env.FACEBOOK_APP_ID || !env.FACEBOOK_APP_SECRET) {
    throw new ServiceUnavailableError("Facebook sign-in is not configured");
  }
  const appToken = `${env.FACEBOOK_APP_ID}|${env.FACEBOOK_APP_SECRET}`;
  const debugUrl = new URL("https://graph.facebook.com/debug_token");
  debugUrl.searchParams.set("input_token", token);
  debugUrl.searchParams.set("access_token", appToken);
  const debugResponse = await fetch(debugUrl);
  if (!debugResponse.ok) throw new UnauthorizedError("Invalid Facebook credential");
  const debugPayload: unknown = await debugResponse.json();
  if (!isRecord(debugPayload) || !isRecord(debugPayload.data)) {
    throw new UnauthorizedError("Facebook credential response is invalid");
  }
  const data = debugPayload.data;
  if ((data.app_id !== undefined && typeof data.app_id !== "string") ||
      (data.user_id !== undefined && typeof data.user_id !== "string") ||
      (data.is_valid !== undefined && typeof data.is_valid !== "boolean") ||
      (data.expires_at !== undefined && typeof data.expires_at !== "number")) {
    throw new UnauthorizedError("Facebook credential response is invalid");
  }
  if (!data?.is_valid || data.app_id !== env.FACEBOOK_APP_ID || !data.user_id ||
      (data.expires_at !== undefined && data.expires_at > 0 && data.expires_at * 1000 <= Date.now())) {
    throw new UnauthorizedError("Facebook credential failed verification");
  }

  const meUrl = new URL("https://graph.facebook.com/me");
  meUrl.searchParams.set("fields", "id,name,email");
  meUrl.searchParams.set("access_token", token);
  const meResponse = await fetch(meUrl);
  if (!meResponse.ok) throw new UnauthorizedError("Unable to verify Facebook profile");
  const profilePayload: unknown = await meResponse.json();
  if (!isRecord(profilePayload) ||
      (profilePayload.id !== undefined && typeof profilePayload.id !== "string") ||
      (profilePayload.name !== undefined && typeof profilePayload.name !== "string") ||
      (profilePayload.email !== undefined && typeof profilePayload.email !== "string")) {
    throw new UnauthorizedError("Facebook profile response is invalid");
  }
  const profile = profilePayload as { id?: string; name?: string; email?: string };
  if (!profile.id || profile.id !== data.user_id) throw new UnauthorizedError("Facebook identity mismatch");
  return {
    provider: "facebook",
    subject: profile.id,
    email: profile.email?.trim().toLowerCase() || null,
    displayName: profile.name?.trim() || "مستخدم أمال",
  };
}
