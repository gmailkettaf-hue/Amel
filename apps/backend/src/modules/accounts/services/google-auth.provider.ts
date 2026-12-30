import { ServiceUnavailableError, UnauthorizedError } from "@amal/errors";
import type { Env } from "../../../types";
import type { VerifiedIdentity } from "./social-auth.types";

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
