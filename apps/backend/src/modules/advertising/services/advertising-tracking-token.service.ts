import { ulid } from "ulid";

export type AdvertisingEvent = "impression" | "click";
export type AdvertisingSurface = "core" | "reels";

export type AdvertisingTrackingPayload = {
  creativeId: string;
  event: AdvertisingEvent;
  surface: AdvertisingSurface;
  nonce: string;
  expiresAt: number;
  version: 1;
};

const encoder = new TextEncoder();

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]!);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function createAdvertisingTrackingToken(
  secret: string,
  input: Omit<AdvertisingTrackingPayload, "nonce" | "expiresAt" | "version">,
  now = Date.now(),
): Promise<string> {
  const payload: AdvertisingTrackingPayload = {
    ...input,
    nonce: ulid(),
    expiresAt: now + 5 * 60 * 1000,
    version: 1,
  };
  const encoded = encodeBase64Url(encoder.encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(encoded));
  return `${encoded}.${encodeBase64Url(new Uint8Array(signature))}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAdvertisingTrackingPayload(value: unknown): value is AdvertisingTrackingPayload {
  return isRecord(value) &&
    value.version === 1 &&
    typeof value.creativeId === "string" && /^[0-9A-HJKMNP-TV-Z]{26}$/.test(value.creativeId) &&
    typeof value.nonce === "string" && /^[0-9A-HJKMNP-TV-Z]{26}$/.test(value.nonce) &&
    (value.event === "impression" || value.event === "click") &&
    (value.surface === "core" || value.surface === "reels") &&
    typeof value.expiresAt === "number" && Number.isSafeInteger(value.expiresAt);
}

export async function verifyAdvertisingTrackingToken(
  secret: string,
  token: string,
  now = Date.now(),
): Promise<AdvertisingTrackingPayload | null> {
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [encoded, signature] = parts;
  try {
    const decoded: unknown = JSON.parse(new TextDecoder().decode(decodeBase64Url(encoded)));
    if (!isAdvertisingTrackingPayload(decoded)) return null;
    const payload = decoded;
    if (payload.expiresAt <= now || payload.expiresAt > now + 6 * 60 * 1000) return null;
    const signatureBytes = decodeBase64Url(signature);
    const signatureBuffer = new ArrayBuffer(signatureBytes.byteLength);
    new Uint8Array(signatureBuffer).set(signatureBytes);
    const valid = await crypto.subtle.verify("HMAC", await hmacKey(secret), signatureBuffer, encoder.encode(encoded));
    return valid ? payload : null;
  } catch {
    return null;
  }
}
