import { beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "cloudflare:workers";
import { ulid } from "ulid";
import type { Env } from "../../../types";
import { app } from "../../../index";
import { createOpaqueToken, hashOpaqueToken, signAccessToken } from "../services/crypto";

const workerEnv: Env = {
  DB: env.DB,
  APP_ENV: "test",
  JWT_SECRET: "workers-vitest-test-secret-32-characters-minimum",
  AUTH_PEPPER: "workers-vitest-test-pepper-32-characters-minimum",
  GOOGLE_CLIENT_ID: "test-google-client-id",
  CORS_ALLOWED_ORIGINS: "https://amal-customer.pages.dev",
};
const secret = workerEnv.JWT_SECRET;

async function clearDatabase() {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM auth_handoff_codes"),
    env.DB.prepare("DELETE FROM firebase_auth_attempts"),
    env.DB.prepare("DELETE FROM social_auth_nonces"),
    env.DB.prepare("DELETE FROM social_auth_rate_limits"),
    env.DB.prepare("DELETE FROM user_identities"),
    env.DB.prepare("DELETE FROM owner_bootstrap_audit"),
    env.DB.prepare("DELETE FROM owner_bootstrap_lock"),
    env.DB.prepare("DELETE FROM user_blocks"),
    env.DB.prepare("DELETE FROM sessions"),
    env.DB.prepare("DELETE FROM verification_tokens"),
    env.DB.prepare("DELETE FROM login_attempts"),
    env.DB.prepare("DELETE FROM user_roles"),
    env.DB.prepare("DELETE FROM user_credentials"),
    env.DB.prepare("DELETE FROM users"),
    env.DB.prepare("DELETE FROM _outbox"),
    env.DB.prepare("DELETE FROM _outbox_dlq"),
    env.DB.prepare("DELETE FROM _inbox"),
    env.DB.prepare("DELETE FROM _idempotency"),
  ]);
}


function encodeBase64Url(value: string | Uint8Array): string {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function jsonRequest(path: string, body: unknown, token?: string) {
  return app.request(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "CF-Connecting-IP": "198.51.100.10",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  }, workerEnv);
}

async function createSession(role: "customer" | "artisan" = "customer") {
  const userId = ulid();
  const now = Date.now();
  const refreshToken = createOpaqueToken();
  const sessionId = ulid();
  await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO users (id, phone, email, display_name, status, created_at, updated_at)
      VALUES (?, NULL, NULL, 'Social Test', 'active', ?, ?)
    `).bind(userId, now, now),
    env.DB.prepare(
      "INSERT INTO user_roles (user_id, role, assigned_at) VALUES (?, ?, ?)",
    ).bind(userId, role, now),
    env.DB.prepare(`
      INSERT INTO sessions
        (id, user_id, refresh_token_hash, expires_at, created_at, last_used_at, ip, user_agent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(sessionId, userId, await hashOpaqueToken(refreshToken), now + 30 * 24 * 60 * 60 * 1000, now, now, "127.0.0.1", "route-test"),
  ]);
  const access = await signAccessToken(userId, [role], secret, now, sessionId);
  return { accessToken: access.token, refreshToken, sessionId, user: { id: userId } };
}

describe("Accounts HTTP routes", () => {
  beforeEach(clearDatabase);


  it("exchanges a short-lived Core handoff code once and only for its bound application origin", async () => {
    const session = await createSession("customer");
    const issued = await jsonRequest("/api/v1/accounts/handoff", {
      targetUrl: "https://amal-customer.pages.dev/",
    }, session.accessToken);
    expect(issued.status).toBe(201);
    const payload = await issued.json() as { code: string };
    expect(payload.code.length).toBeGreaterThanOrEqual(40);

    const exchange = (origin: string) => app.request("/api/v1/accounts/handoff/exchange", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin },
      body: JSON.stringify({ code: payload.code }),
    }, workerEnv);
    expect((await exchange("https://amal-artisan.pages.dev")).status).toBe(401);
    const accepted = await exchange("https://amal-customer.pages.dev");
    expect(accepted.status).toBe(200);
    const returned = await accepted.json() as { accessToken: string; refreshToken?: string; user: { id: string; roles: string[] } };
    expect(returned.accessToken).toBeTruthy();
    expect(returned.refreshToken).toBeUndefined();
    expect(accepted.headers.get("Set-Cookie")).toContain("HttpOnly");
    expect(accepted.headers.get("Set-Cookie")).toContain("amal_refresh=");
    expect(returned.user.id).toBe(session.user.id);
    expect(returned.user.roles).toEqual(["customer"]);
    expect((await exchange("https://amal-customer.pages.dev")).status).toBe(401);
  }, 20_000);

  it("allows credentialed CORS only for approved app origins", async () => {
    const response = await app.request("/api/v1/accounts/refresh", {
      method: "OPTIONS",
      headers: { Origin: "https://amal-customer.pages.dev", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type" },
    }, workerEnv);
    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("https://amal-customer.pages.dev");
    expect(response.headers.get("Access-Control-Allow-Credentials")).toBe("true");
  });

  it("rotates refresh credentials through an HttpOnly cookie and rejects untrusted cookie origins", async () => {
    const session = await createSession("customer");
    const blocked = await app.request("/api/v1/accounts/refresh", {
      method: "POST",
      headers: { Cookie: "amal_refresh=" + session.refreshToken, Origin: "https://evil.example" },
    }, workerEnv);
    expect(blocked.status).toBe(401);

    const refreshed = await app.request("/api/v1/accounts/refresh", {
      method: "POST",
      headers: { Cookie: "amal_refresh=" + session.refreshToken, Origin: "https://amal-customer.pages.dev" },
    }, workerEnv);
    expect(refreshed.status).toBe(200);
    const payload = await refreshed.json() as { accessToken: string; refreshToken?: string };
    expect(payload.accessToken).toBeTruthy();
    expect(payload.refreshToken).toBeUndefined();
    const cookie = refreshed.headers.get("Set-Cookie") ?? "";
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("amal_refresh=");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/api/v1/accounts");

    const productionSession = await createSession("customer");
    const productionRefresh = await app.request("/api/v1/accounts/refresh", {
      method: "POST",
      headers: { Cookie: "amal_refresh=" + productionSession.refreshToken, Origin: "https://amal-customer.pages.dev" },
    }, { ...workerEnv, APP_ENV: "production" });
    expect(productionRefresh.status).toBe(200);
    const productionCookie = productionRefresh.headers.get("Set-Cookie") ?? "";
    expect(productionCookie).toContain("HttpOnly");
    expect(productionCookie).toContain("Secure");
    expect(productionCookie).toContain("SameSite=Lax");
    expect(productionCookie).not.toContain("Partitioned");
  });

  it("revokes the cookie-backed session and clears the refresh cookie during logout", async () => {
    const session = await createSession("customer");
    const response = await app.request("/api/v1/accounts/logout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: "amal_refresh=" + session.refreshToken,
        Origin: "https://amal-customer.pages.dev",
      },
      body: "{}",
    }, workerEnv);
    expect(response.status).toBe(204);
    const cookie = response.headers.get("Set-Cookie") ?? "";
    expect(cookie).toContain("Max-Age=0");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Path=/api/v1/accounts");
    const remaining = await env.DB.prepare("SELECT COUNT(*) AS count FROM sessions WHERE id = ?")
      .bind(session.sessionId).first<{ count: number }>();
    expect(remaining?.count).toBe(0);
  });
  it("rejects JSON refresh-token fallback and cookie requests without an allowed Origin", async () => {
    const session = await createSession("customer");
    const bodyRefresh = await app.request("/api/v1/accounts/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://amal-customer.pages.dev" },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    }, workerEnv);
    expect(bodyRefresh.status).not.toBe(200);

    const productionEnv = { ...workerEnv, APP_ENV: "production" as const };
    const originlessRefresh = await app.request("/api/v1/accounts/refresh", {
      method: "POST",
      headers: { Cookie: "amal_refresh=" + session.refreshToken },
    }, productionEnv);
    expect(originlessRefresh.status).toBe(401);

    const bodyLogout = await app.request("/api/v1/accounts/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://amal-customer.pages.dev" },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    }, workerEnv);
    expect(bodyLogout.status).toBe(204);
    const unrevoked = await env.DB.prepare("SELECT COUNT(*) AS count FROM sessions WHERE id = ?")
      .bind(session.sessionId).first<{ count: number }>();
    expect(unrevoked?.count).toBe(1);

    const originlessLogout = await app.request("/api/v1/accounts/logout", {
      method: "POST",
      headers: { Cookie: "amal_refresh=" + session.refreshToken },
    }, productionEnv);
    expect(originlessLogout.status).toBe(401);
  });

  it("rejects non-object Firebase and handoff request bodies without throwing", async () => {
    expect((await jsonRequest("/api/v1/accounts/firebase/session", null)).status).toBe(400);
    expect((await jsonRequest("/api/v1/accounts/firebase/session", ["not-an-object"])).status).toBe(400);
    const exchange = await app.request("/api/v1/accounts/handoff/exchange", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://amal-customer.pages.dev" },
      body: "null",
    }, workerEnv);
    expect(exchange.status).toBe(400);
    const arrayExchange = await app.request("/api/v1/accounts/handoff/exchange", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://amal-customer.pages.dev" },
      body: JSON.stringify(["not-an-object"]),
    }, workerEnv);
    expect(arrayExchange.status).toBe(400);
  });

  it("keeps provisioned email/password login while retiring public registration and OTP routes", async () => {
    expect((await jsonRequest("/api/v1/accounts/register", {})).status).toBe(404);
    expect((await jsonRequest("/api/v1/accounts/login", {})).status).toBe(422);
    expect((await jsonRequest("/api/v1/accounts/request-otp", {})).status).toBe(404);
    expect((await jsonRequest("/api/v1/accounts/verify-otp", {})).status).toBe(404);

    const challengeResponse = await jsonRequest("/api/v1/accounts/social/nonce", { provider: "google" });
    expect(challengeResponse.status).toBe(201);
    const challenge = await challengeResponse.json() as { nonce: string; expiresAt: number };
    expect(challenge.nonce).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(challenge.expiresAt).toBeGreaterThan(Date.now());

    const payload = { provider: "google", credential: "not.a.valid.jwt.invalid", nonce: challenge.nonce };
    const clientSelectedRole = await jsonRequest("/api/v1/accounts/social", {
      ...payload, roles: ["artisan"],
    });
    expect(clientSelectedRole.status).toBe(422);
    const providerMismatch = await jsonRequest("/api/v1/accounts/social", { ...payload, provider: "facebook" });
    expect(providerMismatch.status).toBe(401);
    const invalidCredential = await jsonRequest("/api/v1/accounts/social", payload);
    expect(invalidCredential.status).toBe(401);
    const replay = await jsonRequest("/api/v1/accounts/social", payload);
    expect(replay.status).toBe(401);

    const stored = await env.DB.prepare(
      "SELECT consumed_at FROM social_auth_nonces WHERE provider = 'google' LIMIT 1",
    ).first<{ consumed_at: number | null }>();
    expect(stored?.consumed_at).not.toBeNull();
    expect((await jsonRequest("/api/v1/accounts/social/nonce", { provider: "sms" })).status).toBe(422);
  }, 20_000);


  it("rate limits social challenge issuance and authentication per provider and client IP", async () => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect((await jsonRequest("/api/v1/accounts/social/nonce", { provider: "google" })).status).toBe(201);
    }
    expect((await jsonRequest("/api/v1/accounts/social/nonce", { provider: "google" })).status).toBe(429);

    // Authentication has an independent bucket, so it remains testable after challenge issuance is capped.
    const otherIpRequest = (body: unknown) => app.request("/api/v1/accounts/social", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.11" },
      body: JSON.stringify(body),
    }, workerEnv);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const challenge = await env.DB.prepare(
        "INSERT INTO social_auth_nonces (nonce_hash, provider, expires_at, created_at) VALUES (?, 'google', ?, ?) RETURNING nonce_hash",
      ).bind("rate-limit-test-" + attempt, Date.now() + 60_000, Date.now()).first<{ nonce_hash: string }>();
      expect(challenge?.nonce_hash).toBeTruthy();
      const response = await otherIpRequest({
        provider: "google", credential: "invalid.jwt.credential",
        nonce: "rate-limit-test-" + attempt,
      });
      // The nonce hash is deliberately not the real SHA-256 hash, so these are rejected after consuming the rate bucket.
      expect(response.status).toBe(401);
    }
    const blocked = await otherIpRequest({
      provider: "google", credential: "invalid.jwt.credential",
      nonce: "rate-limit-final",
    });
    expect(blocked.status).toBe(429);
  }, 20_000);

  it("creates a social session from a cryptographically valid Google ID token", async () => {
    const publicExponent = new Uint8Array([1, 0, 1]);
    const algorithm: RsaHashedKeyGenParams = {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent,
      hash: "SHA-256",
    };
    const pair = await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"]) as CryptoKeyPair;
    const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
    const signingKey = { ...jwk, kid: "amal-test-google-key", use: "sig", alg: "RS256" };
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(
      JSON.stringify({ keys: [signingKey] }),
      { status: 200, headers: { "Cache-Control": "public, max-age=300" } },
    ));
    try {
      const challengeResponse = await jsonRequest("/api/v1/accounts/social/nonce", { provider: "google" });
      const challenge = await challengeResponse.json() as { nonce: string };
      const now = Math.floor(Date.now() / 1000);
      const signingInput = [
        encodeBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT", kid: "amal-test-google-key" })),
        encodeBase64Url(JSON.stringify({
          iss: "https://accounts.google.com",
          aud: workerEnv.GOOGLE_CLIENT_ID,
          sub: "google-test-subject-1",
          email: "google-test@example.com",
          email_verified: true,
          name: "Google Test",
          iat: now,
          exp: now + 600,
          nonce: challenge.nonce,
        })),
      ].join(".");
      const signingBytes = new TextEncoder().encode(signingInput);
      const signingBuffer = new ArrayBuffer(signingBytes.byteLength);
      new Uint8Array(signingBuffer).set(signingBytes);
      const signature = await crypto.subtle.sign(
        "RSASSA-PKCS1-v1_5",
        pair.privateKey,
        signingBuffer,
      );
      const credential = signingInput + "." + encodeBase64Url(new Uint8Array(signature));
      const response = await jsonRequest("/api/v1/accounts/social", {
        provider: "google", credential, nonce: challenge.nonce,
      });
      expect(response.status).toBe(200);
      const session = await response.json() as {
        accessToken: string;
        user: { id: string; phone: string | null; email: string; roles: string[] };
      };
      expect(session.accessToken).toBeTruthy();
      expect(session.user.phone).toBeNull();
      expect(session.user.email).toBe("google-test@example.com");
      expect(session.user.roles).toEqual(["customer"]);
      const tokenPayload = JSON.parse(atob(session.accessToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { sid?: string };
      const storedSession = await env.DB.prepare(
        "SELECT id FROM sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 1",
      ).bind(session.user.id).first<{ id: string }>();
      expect(tokenPayload.sid).toBeTruthy();
      expect(storedSession?.id).toBe(tokenPayload.sid);
      expect(fetchMock).toHaveBeenCalledOnce();
    } finally {
      fetchMock.mockRestore();
    }
  }, 20_000);

  it("links a verified Google identity to the existing bootstrapped owner without losing roles or credentials", async () => {
    workerEnv.OWNER_BOOTSTRAP_EMAIL = "legacy-owner@example.com";
    const ownerId = ulid();
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO users (id, phone, email, display_name, status, created_at, updated_at)
        VALUES (?, '+213551234567', 'legacy-owner@example.com', 'Legacy Owner', 'active', ?, ?)
      `).bind(ownerId, now, now),
      env.DB.prepare(
        "INSERT INTO user_roles (user_id, role, assigned_at) VALUES (?, 'admin', ?), (?, 'super_admin', ?)",
      ).bind(ownerId, now, ownerId, now),
      env.DB.prepare(
        "INSERT INTO user_credentials (user_id, password_hash, password_updated_at, created_at, updated_at) VALUES (?, 'preserved-credential-hash', ?, ?, ?)",
      ).bind(ownerId, now, now, now),
      env.DB.prepare(`
        INSERT INTO sessions
          (id, user_id, refresh_token_hash, expires_at, created_at, last_used_at, ip, user_agent)
        VALUES (?, ?, 'preexisting-owner-session-hash', ?, ?, ?, '127.0.0.1', 'legacy-session')
      `).bind(ulid(), ownerId, now + 86_400_000, now, now),
      env.DB.prepare(
        "INSERT INTO owner_bootstrap_lock (singleton, owner_user_id, created_at) VALUES (1, ?, ?)",
      ).bind(ownerId, now),
      env.DB.prepare(
        "INSERT INTO owner_bootstrap_audit (id, owner_user_id, action, created_at) VALUES ('owner-bootstrap-v1', ?, 'owner_promoted', ?)",
      ).bind(ownerId, now),
    ]);

    const publicExponent = Uint8Array.from([1, 0, 1]);
    const algorithm: RsaHashedKeyGenParams = {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent,
      hash: "SHA-256",
    };
    const pair = await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"]) as CryptoKeyPair;
    const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
    const signingKey = { ...jwk, kid: "amal-test-owner-google-key", use: "sig", alg: "RS256" };
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(
      JSON.stringify({ keys: [signingKey] }),
      { status: 200, headers: { "Cache-Control": "public, max-age=300" } },
    ));

    try {
      const challengeResponse = await jsonRequest("/api/v1/accounts/social/nonce", { provider: "google" });
      const challenge = await challengeResponse.json() as { nonce: string };
      const nowSeconds = Math.floor(Date.now() / 1000);
      const signingInput = [
        encodeBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT", kid: "amal-test-owner-google-key" })),
        encodeBase64Url(JSON.stringify({
          iss: "https://accounts.google.com",
          aud: workerEnv.GOOGLE_CLIENT_ID,
          sub: "google-legacy-owner-subject",
          email: "legacy-owner@example.com",
          email_verified: true,
          name: "Legacy Owner",
          iat: nowSeconds,
          exp: nowSeconds + 600,
          nonce: challenge.nonce,
        })),
      ].join(".");
      const signingBytes = new TextEncoder().encode(signingInput);
      const signingBuffer = new ArrayBuffer(signingBytes.byteLength);
      new Uint8Array(signingBuffer).set(signingBytes);
      const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, signingBuffer);
      const credential = signingInput + "." + encodeBase64Url(new Uint8Array(signature));

      const response = await jsonRequest("/api/v1/accounts/social", {
        provider: "google", credential, nonce: challenge.nonce, roles: ["customer"],
      });
      expect(response.status).toBe(200);
      const session = await response.json() as {
        user: { id: string; phone: string | null; roles: string[] };
      };
      expect(session.user.id).toBe(ownerId);
      expect(session.user.phone).toBe("+213551234567");
      expect(session.user.roles).toEqual(["admin", "customer", "super_admin"]);

      const linked = await env.DB.prepare(
        "SELECT user_id FROM user_identities WHERE provider = 'google' AND provider_subject = ?",
      ).bind("google-legacy-owner-subject").first<{ user_id: string }>();
      expect(linked?.user_id).toBe(ownerId);
      const preserved = await env.DB.prepare(`
        SELECT
          (SELECT COUNT(*) FROM user_roles WHERE user_id = ?) AS role_count,
          (SELECT COUNT(*) FROM user_credentials WHERE user_id = ?) AS credential_count,
          (SELECT COUNT(*) FROM sessions WHERE user_id = ?) AS session_count
      `).bind(ownerId, ownerId, ownerId).first<{
        role_count: number; credential_count: number; session_count: number;
      }>();
      expect(preserved).toEqual({ role_count: 3, credential_count: 1, session_count: 2 });
    } finally {
      fetchMock.mockRestore();
      delete workerEnv.OWNER_BOOTSTRAP_EMAIL;
    }
  }, 20_000);

  it("validates Facebook app binding and profile identity before creating a session", async () => {
    workerEnv.FACEBOOK_APP_ID = "amal-test-facebook-app";
    workerEnv.FACEBOOK_APP_SECRET = "amal-test-facebook-secret";
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async input => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/debug_token")) {
        return new Response(JSON.stringify({ data: {
          app_id: workerEnv.FACEBOOK_APP_ID,
          user_id: "facebook-test-subject",
          is_valid: true,
          expires_at: Math.floor(Date.now() / 1000) + 600,
        } }), { status: 200 });
      }
      if (url.pathname.endsWith("/me")) {
        return new Response(JSON.stringify({
          id: "facebook-test-subject",
          name: "Facebook Test",
          email: "facebook-test@example.com",
        }), { status: 200 });
      }
      return new Response("not found", { status: 404 });
    });
    try {
      const challengeResponse = await jsonRequest("/api/v1/accounts/social/nonce", { provider: "facebook" });
      const challenge = await challengeResponse.json() as { nonce: string };
      const response = await jsonRequest("/api/v1/accounts/social", {
        provider: "facebook",
        credential: "facebook-access-token-for-tests",
        nonce: challenge.nonce,
        roles: ["artisan"],
      });
      expect(response.status).toBe(200);
      const session = await response.json() as {
        accessToken: string;
        user: { phone: string | null; email: string; roles: string[] };
      };
      expect(session.accessToken).toBeTruthy();
      expect(session.user.phone).toBeNull();
      expect(session.user.email).toBe("facebook-test@example.com");
      expect(session.user.roles).toContain("artisan");
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      fetchMock.mockRestore();
      delete workerEnv.FACEBOOK_APP_ID;
      delete workerEnv.FACEBOOK_APP_SECRET;
    }
  }, 20_000);

  it("rejects access tokens without a session ID outside the test environment", async () => {
    const session = await createSession("customer");
    const legacyToken = await signAccessToken(
      session.user.id,
      ["customer"],
      secret,
      Date.now(),
    );
    const response = await app.request("/api/v1/accounts/me", {
      headers: { Authorization: `Bearer ${legacyToken.token}` },
    }, { ...workerEnv, APP_ENV: "production" });
    expect(response.status).toBe(401);
  });

  it("supports current account, refresh and logout for social sessions", async () => {
    const session = await createSession();
    const me = await app.request("/api/v1/accounts/me", {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    }, workerEnv);
    expect(me.status).toBe(200);
    const profile = await me.json() as { id: string; phone: string | null };
    expect(profile.id).toBe(session.user.id);
    expect(profile.phone).toBeNull();

    const refresh = await app.request("/api/v1/accounts/refresh", {
      method: "POST",
      headers: { Cookie: `amal_refresh=${session.refreshToken}`, Origin: "https://amal-customer.pages.dev" },
    }, workerEnv);
    expect(refresh.status).toBe(200);
    const rotated = await refresh.json() as { accessToken: string };
    expect(refresh.headers.get("Set-Cookie")).toContain("amal_refresh=");
    expect((await app.request("/api/v1/accounts/me", {
      headers:{Authorization:`Bearer ${session.accessToken}`},
    },workerEnv)).status).toBe(401);
    expect((await app.request("/api/v1/accounts/me", {
      headers:{Authorization:`Bearer ${rotated.accessToken}`},
    },workerEnv)).status).toBe(200);

    const rotatedCookie = refresh.headers.get("Set-Cookie")?.match(/amal_refresh=([^;]+)/)?.[1];
    expect(rotatedCookie).toBeTruthy();
    const logout = await app.request("/api/v1/accounts/logout", {
      method: "POST",
      headers: { Cookie: `amal_refresh=${rotatedCookie}`, Origin: "https://amal-customer.pages.dev" },
    }, workerEnv);
    expect(logout.status).toBe(204);
    const revokedAccess = await app.request("/api/v1/accounts/me", {
      headers:{Authorization:`Bearer ${rotated.accessToken}`},
    },workerEnv);
    expect(revokedAccess.status).toBe(401);
    const reused = await app.request("/api/v1/accounts/refresh", {
      method: "POST",
      headers: { Cookie: `amal_refresh=${rotatedCookie}`, Origin: "https://amal-customer.pages.dev" },
    }, workerEnv);
    expect(reused.status).toBe(401);
  }, 20_000);

  it("allows only one concurrent refresh rotation for the same token", async () => {
    const session = await createSession();
    const refreshWithCookie = () => app.request("/api/v1/accounts/refresh", {
      method: "POST",
      headers: { Cookie: `amal_refresh=${session.refreshToken}`, Origin: "https://amal-customer.pages.dev" },
    }, workerEnv);
    const attempts = await Promise.all([refreshWithCookie(), refreshWithCookie()]);
    expect(attempts.map(response => response.status).sort()).toEqual([200, 401]);
    const winner = attempts.find(response => response.status === 200)!;
    expect(winner.headers.get("Set-Cookie")).toContain("amal_refresh=");
    expect((await refreshWithCookie()).status).toBe(401);
  }, 20_000);

  it("enforces authentication, role guards and user block permissions", async () => {
    const missingAuth = await app.request("/api/v1/accounts/me", undefined, workerEnv);
    expect(missingAuth.status).toBe(401);
    const invalidToken = await app.request("/api/v1/accounts/me", {
      headers: { Authorization: "Bearer invalid.token.value" },
    }, workerEnv);
    expect(invalidToken.status).toBe(401);

    await env.DB.prepare("INSERT INTO users (id, phone, display_name, status, created_at, updated_at) VALUES (?, NULL, 'No Role', 'active', 1, 1)")
      .bind("01ARZ3NDEKTSV4RRFFQ69G5FAV").run();
    const invalidRole = await signAccessToken(
      "01ARZ3NDEKTSV4RRFFQ69G5FAV",
      ["unknown"],
      secret,
    );
    const forbidden = await app.request("/api/v1/accounts/me", {
      headers: { Authorization: `Bearer ${invalidRole.token}` },
    }, workerEnv);
    expect(forbidden.status).toBe(403);

    const unknownUser = await signAccessToken(
      "01ARZ3NDEKTSV4RRFFQ69G5FAW",
      ["customer"],
      secret,
    );
    const notFound = await app.request("/api/v1/accounts/me", {
      headers: { Authorization: `Bearer ${unknownUser.token}` },
    }, workerEnv);
    expect(notFound.status).toBe(401);

    const blocker = await createSession();
    const blocked = await createSession("artisan");
    const block = await jsonRequest(
      `/api/v1/accounts/blocks/${blocked.user.id}`,
      { reason: "spam" },
      blocker.accessToken,
    );
    expect(block.status).toBe(204);

    const unblock = await app.request(`/api/v1/accounts/blocks/${blocked.user.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${blocker.accessToken}` },
    }, workerEnv);
    expect(unblock.status).toBe(204);

    const invalidId = await jsonRequest("/api/v1/accounts/blocks/not-a-ulid", {}, blocker.accessToken);
    expect(invalidId.status).toBe(422);
  }, 20_000);
  it("derives administrator authorization from D1 roles, not token role claims", async () => {
    const customer = await createSession("customer");
    const forgedAdminToken = await signAccessToken(customer.user.id, ["super_admin"], secret);
    const response = await app.request("/api/v1/admin/users", {
      headers: { Authorization: `Bearer ${forgedAdminToken.token}` },
    }, workerEnv);
    expect(response.status).toBe(403);

    const storedRoles = await env.DB.prepare(
      "SELECT role FROM user_roles WHERE user_id=? ORDER BY role",
    ).bind(customer.user.id).all<{ role: string }>();
    expect(storedRoles.results.map(row => row.role)).toEqual(["customer"]);
  });


});
