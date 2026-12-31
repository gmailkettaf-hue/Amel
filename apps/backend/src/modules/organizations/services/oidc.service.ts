import { ServiceUnavailableError, UnauthorizedError } from "@amal/errors";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type OidcJwk = JsonWebKey & { kid?: string; use?: string; alg?: string; crv?: string };

function isOidcJwk(value: unknown): value is OidcJwk {
  return isRecord(value) &&
    typeof value.kty === "string" &&
    (value.kid === undefined || typeof value.kid === "string") &&
    (value.use === undefined || typeof value.use === "string") &&
    (value.alg === undefined || typeof value.alg === "string") &&
    (value.crv === undefined || typeof value.crv === "string");
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return copy.buffer;
}

function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function encodeBase64Url(value: Uint8Array): string {
  let binary = "";
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function randomToken(bytes = 32): string {
  return encodeBase64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}

function httpsUrl(value: string, label: string): URL {
  let url: URL;
  try { url = new URL(value); } catch { throw new UnauthorizedError(`Invalid OIDC ${label}`); }
  if (url.protocol !== "https:" || url.username || url.password ||
      url.hostname === "localhost" || url.hostname.endsWith(".localhost") ||
      url.hostname.endsWith(".local") || url.hostname.endsWith(".internal") ||
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(url.hostname) || url.hostname.includes(":")) {
    throw new UnauthorizedError(`OIDC ${label} must be a public HTTPS URL`);
  }
  return url;
}

async function encryptionKey(encoded: string): Promise<CryptoKey> {
  let bytes: Uint8Array;
  try { bytes = decodeBase64Url(encoded); } catch { throw new ServiceUnavailableError("OIDC_ENCRYPTION_KEY must be base64url-encoded material containing 32 bytes"); }
  if (bytes.length !== 32) throw new ServiceUnavailableError("OIDC_ENCRYPTION_KEY must decode to exactly 32 bytes");
  return crypto.subtle.importKey("raw", toArrayBuffer(bytes), "AES-GCM", false, ["encrypt","decrypt"]);
}

export async function encryptOidcSecret(value: string, encodedKey: string): Promise<string> {
  const key = await encryptionKey(encodedKey);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({name:"AES-GCM",iv:toArrayBuffer(iv)},key,toArrayBuffer(encoder.encode(value)));
  return `${encodeBase64Url(iv)}.${encodeBase64Url(new Uint8Array(ciphertext))}`;
}

export async function decryptOidcSecret(value: string, encodedKey: string): Promise<string> {
  try {
    const [ivText,cipherText,extra] = value.split(".");
    if (!ivText || !cipherText || extra !== undefined) throw new Error("Invalid encrypted value");
    const key = await encryptionKey(encodedKey);
    const plaintext = await crypto.subtle.decrypt(
      {name:"AES-GCM",iv:toArrayBuffer(decodeBase64Url(ivText))},key,toArrayBuffer(decodeBase64Url(cipherText)),
    );
    return decoder.decode(plaintext);
  } catch {
    throw new ServiceUnavailableError("OIDC provider secret cannot be decrypted; check the encryption key");
  }
}

export interface OidcProviderRecord {
  id: string;
  organization_id: string;
  issuer: string;
  client_id: string;
  redirect_uri: string;
  scopes: string;
  enabled: number;
  client_secret_ciphertext: string | null;
}

interface DiscoveryDocument {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
}

export async function validateOidcIssuer(issuer: string): Promise<void> {
  await discovery(issuer);
}

async function discovery(issuer: string): Promise<DiscoveryDocument> {
  const normalizedIssuer = issuer;
  const issuerUrl = httpsUrl(normalizedIssuer,"issuer");
  if (issuerUrl.search || issuerUrl.hash) throw new UnauthorizedError("OIDC issuer must not contain query or fragment components");
  const discoveryUrl = httpsUrl(`${normalizedIssuer.replace(/\/$/,"")}/.well-known/openid-configuration`,"discovery URL");
  const response = await fetch(discoveryUrl, {
    headers:{Accept:"application/json"},
    redirect:"error",
    signal:AbortSignal.timeout(7000),
  });
  if (!response.ok) throw new UnauthorizedError("OIDC provider discovery failed");
  const data: unknown = await response.json();
  if (!isRecord(data) || typeof data.issuer !== "string" || data.issuer !== normalizedIssuer ||
      typeof data.authorization_endpoint !== "string" ||
      typeof data.token_endpoint !== "string" || typeof data.jwks_uri !== "string") {
    throw new UnauthorizedError("OIDC discovery metadata is invalid");
  }
  const document: DiscoveryDocument = {
    issuer: data.issuer,
    authorization_endpoint: data.authorization_endpoint,
    token_endpoint: data.token_endpoint,
    jwks_uri: data.jwks_uri,
  };
  httpsUrl(document.authorization_endpoint,"authorization endpoint");
  httpsUrl(document.token_endpoint,"token endpoint");
  httpsUrl(document.jwks_uri,"JWKS URL");
  return document;
}

export async function createOidcAuthorization(provider: OidcProviderRecord) {
  if (!provider.enabled) throw new UnauthorizedError("Organization sign-in provider is disabled");
  const metadata = await discovery(provider.issuer);
  const state = randomToken();
  const nonce = randomToken();
  const verifier = randomToken(48);
  const challenge = encodeBase64Url(new Uint8Array(await crypto.subtle.digest("SHA-256",toArrayBuffer(encoder.encode(verifier)))));
  const url = new URL(metadata.authorization_endpoint);
  url.searchParams.set("client_id",provider.client_id);
  url.searchParams.set("redirect_uri",provider.redirect_uri);
  url.searchParams.set("response_type","code");
  url.searchParams.set("scope",provider.scopes || "openid email profile");
  url.searchParams.set("state",state);
  url.searchParams.set("nonce",nonce);
  url.searchParams.set("code_challenge",challenge);
  url.searchParams.set("code_challenge_method","S256");
  return {authorizationUrl:url.toString(),state,nonce,verifier};
}

export interface OidcIdentityClaims {
  issuer: string;
  subject: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
}

export async function exchangeAndVerifyOidcCode(input: {
  provider: OidcProviderRecord;
  code: string;
  verifier: string;
  nonce: string;
  clientSecret: string;
}): Promise<OidcIdentityClaims> {
  const metadata = await discovery(input.provider.issuer);
  const tokenResponse = await fetch(httpsUrl(metadata.token_endpoint,"token endpoint"),{
    method:"POST",
    headers:{"Content-Type":"application/x-www-form-urlencoded",Accept:"application/json"},
    body:new URLSearchParams({
      grant_type:"authorization_code",
      code:input.code,
      redirect_uri:input.provider.redirect_uri,
      client_id:input.provider.client_id,
      client_secret:input.clientSecret,
      code_verifier:input.verifier,
    }),
    redirect:"error",
    signal:AbortSignal.timeout(7000),
  });
  if (!tokenResponse.ok) throw new UnauthorizedError("OIDC authorization code exchange failed");
  const tokenPayload: unknown = await tokenResponse.json();
  if (!isRecord(tokenPayload) || typeof tokenPayload.id_token !== "string" || tokenPayload.id_token.length > 20000) {
    throw new UnauthorizedError("OIDC provider did not return a valid ID token");
  }
  const parts = tokenPayload.id_token.split(".");
  if (parts.length !== 3) throw new UnauthorizedError("OIDC ID token is malformed");
  let header: { alg?: string; kid?: string; typ?: string };
  let claims: Record<string, unknown>;
  try {
    const parsedHeader: unknown = JSON.parse(decoder.decode(decodeBase64Url(parts[0])));
    const parsedClaims: unknown = JSON.parse(decoder.decode(decodeBase64Url(parts[1])));
    if (!isRecord(parsedHeader) || !isRecord(parsedClaims)) throw new Error("Invalid JWT JSON shape");
    if ((parsedHeader.alg !== undefined && typeof parsedHeader.alg !== "string") ||
        (parsedHeader.kid !== undefined && typeof parsedHeader.kid !== "string") ||
        (parsedHeader.typ !== undefined && typeof parsedHeader.typ !== "string") ||
        parsedHeader.crit !== undefined) throw new Error("Invalid JWT header");
    header = { alg: parsedHeader.alg, kid: parsedHeader.kid, typ: parsedHeader.typ };
    claims = parsedClaims;
  } catch { throw new UnauthorizedError("OIDC ID token is malformed"); }
  if (header.typ && header.typ !== "JWT") throw new UnauthorizedError("OIDC ID token header is invalid");
  if ((claims.aud !== undefined && typeof claims.aud !== "string" &&
      !(Array.isArray(claims.aud) && claims.aud.every(value => typeof value === "string"))) ||
      (claims.azp !== undefined && typeof claims.azp !== "string") ||
      (claims.email !== undefined && (typeof claims.email !== "string" || claims.email.length > 254)) ||
      (claims.email_verified !== undefined && typeof claims.email_verified !== "boolean") ||
      (claims.name !== undefined && typeof claims.name !== "string")) {
    throw new UnauthorizedError("OIDC ID token claims have an invalid shape");
  }
  if (!header.kid || (header.alg !== "RS256" && header.alg !== "ES256")) {
    throw new UnauthorizedError("OIDC ID token signing algorithm is not supported");
  }
  const jwksResponse = await fetch(httpsUrl(metadata.jwks_uri,"JWKS URL"),{
    headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(7000),
  });
  if (!jwksResponse.ok) throw new UnauthorizedError("OIDC signing keys could not be loaded");
  const jwksPayload: unknown = await jwksResponse.json();
  if (!isRecord(jwksPayload) || !Array.isArray(jwksPayload.keys) || !jwksPayload.keys.every(isOidcJwk)) {
    throw new UnauthorizedError("OIDC signing keys document is invalid");
  }
  const jwk = jwksPayload.keys.find(key => key.kid === header.kid);
  if (!jwk) throw new UnauthorizedError("OIDC signing key was not found");
  if ((jwk.alg && jwk.alg !== header.alg) ||
      (header.alg === "RS256" && jwk.kty !== "RSA") ||
      (header.alg === "ES256" && (jwk.kty !== "EC" || jwk.crv !== "P-256"))) {
    throw new UnauthorizedError("OIDC signing key does not match the declared algorithm");
  }
  const params = header.alg === "RS256"
    ? {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"}
    : {name:"ECDSA",namedCurve:"P-256"};
  if (jwk.use && jwk.use !== "sig") {
    throw new UnauthorizedError("OIDC signing key usage is invalid");
  }
  const key = await crypto.subtle.importKey("jwk",jwk,params,false,["verify"]);
  const signature = decodeBase64Url(parts[2]);
  const signingInput = encoder.encode(`${parts[0]}.${parts[1]}`);
  const signatureValid = header.alg === "RS256"
    ? await crypto.subtle.verify({name:"RSASSA-PKCS1-v1_5"},key,toArrayBuffer(signature),toArrayBuffer(signingInput))
    : await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,toArrayBuffer(signature),toArrayBuffer(signingInput));
  const now = Math.floor(Date.now()/1000);
  const audiences = typeof claims.aud === "string" ? [claims.aud] :
    Array.isArray(claims.aud) ? claims.aud.filter((value): value is string => typeof value === "string") : [];
  if (!signatureValid || claims.iss !== input.provider.issuer ||
      !audiences.includes(input.provider.client_id) ||
      (claims.azp !== undefined && claims.azp !== input.provider.client_id) ||
      (audiences.length > 1 && claims.azp !== input.provider.client_id) ||
      typeof claims.sub !== "string" || claims.sub.length < 1 || claims.sub.length > 255 ||
      typeof claims.exp !== "number" || !Number.isSafeInteger(claims.exp) || claims.exp <= now ||
      typeof claims.iat !== "number" || !Number.isSafeInteger(claims.iat) || claims.iat > now + 60 ||
      (claims.nbf !== undefined && (typeof claims.nbf !== "number" || !Number.isSafeInteger(claims.nbf) || claims.nbf > now + 60)) ||
      claims.nonce !== input.nonce) {
    throw new UnauthorizedError("OIDC ID token validation failed");
  }
  const email = typeof claims.email === "string" && claims.email.length <= 254 ? claims.email.trim().toLowerCase() : null;
  const emailVerified = claims.email_verified === true;
  return {
    issuer:input.provider.issuer,
    subject:claims.sub,
    email,
    emailVerified,
    displayName:typeof claims.name === "string" ? claims.name.slice(0,160) : null,
  };
}
