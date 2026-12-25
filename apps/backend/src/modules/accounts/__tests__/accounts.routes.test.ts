import { beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "cloudflare:test";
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
};
const secret = workerEnv.JWT_SECRET;

async function clearDatabase() {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM social_auth_nonces"),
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
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  }, workerEnv);
}

async function createSession(role: "customer" | "artisan" = "customer") {
  const userId = ulid();
  const now = Date.now();
  const refreshToken = createOpaqueToken();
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
    `).bind(ulid(), userId, await hashOpaqueToken(refreshToken), now + 30 * 24 * 60 * 60 * 1000, now, now, "127.0.0.1", "route-test"),
  ]);
  const access = await signAccessToken(userId, [role], secret, now);
  return { accessToken: access.token, refreshToken, user: { id: userId } };
}

describe("Accounts HTTP routes", () => {
  beforeEach(clearDatabase);

  it("retires phone/password/OTP routes and enforces single-use social challenges", async () => {
    expect((await jsonRequest("/api/v1/accounts/register", {})).status).toBe(404);
    expect((await jsonRequest("/api/v1/accounts/login", {})).status).toBe(404);
    expect((await jsonRequest("/api/v1/accounts/request-otp", {})).status).toBe(404);
    expect((await jsonRequest("/api/v1/accounts/verify-otp", {})).status).toBe(404);

    const challengeResponse = await jsonRequest("/api/v1/accounts/social/nonce", { provider: "google" });
    expect(challengeResponse.status).toBe(201);
    const challenge = await challengeResponse.json() as { nonce: string; expiresAt: number };
    expect(challenge.nonce).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(challenge.expiresAt).toBeGreaterThan(Date.now());

    const payload = { provider: "google", credential: "not.a.valid.jwt.invalid", nonce: challenge.nonce, roles: ["customer"] };
    const providerMismatch = await jsonRequest("/api/v1/accounts/social", { ...payload, provider: "facebook" });
    expect(providerMismatch.status).toBe(422);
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

  it("creates a social session from a cryptographically valid Google ID token", async () => {
    const publicExponent = new ArrayBuffer(3);
    new Uint8Array(publicExponent).set([1, 0, 1]);
    const pair = await crypto.subtle.generateKey({
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent,
      hash: "SHA-256",
    } as unknown as RsaHashedKeyGenParams, true, ["sign", "verify"]) as CryptoKeyPair;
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
        provider: "google", credential, nonce: challenge.nonce, roles: ["customer"],
      });
      expect(response.status).toBe(200);
      const session = await response.json() as {
        accessToken: string;
        user: { phone: string | null; email: string; roles: string[] };
      };
      expect(session.accessToken).toBeTruthy();
      expect(session.user.phone).toBeNull();
      expect(session.user.email).toBe("google-test@example.com");
      expect(session.user.roles).toContain("customer");
      expect(fetchMock).toHaveBeenCalledOnce();
    } finally {
      fetchMock.mockRestore();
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

  it("supports current account, refresh and logout for social sessions", async () => {
    const session = await createSession();
    const me = await app.request("/api/v1/accounts/me", {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    }, workerEnv);
    expect(me.status).toBe(200);
    const profile = await me.json() as { id: string; phone: string | null };
    expect(profile.id).toBe(session.user.id);
    expect(profile.phone).toBeNull();

    const refresh = await jsonRequest("/api/v1/accounts/refresh", { refreshToken: session.refreshToken });
    expect(refresh.status).toBe(200);
    const rotated = await refresh.json() as { refreshToken: string };
    expect(rotated.refreshToken).not.toBe(session.refreshToken);

    const logout = await jsonRequest("/api/v1/accounts/logout", { refreshToken: rotated.refreshToken });
    expect(logout.status).toBe(204);
    const reused = await jsonRequest("/api/v1/accounts/refresh", { refreshToken: rotated.refreshToken });
    expect(reused.status).toBe(401);
  }, 20_000);

  it("allows only one concurrent refresh rotation for the same token", async () => {
    const session = await createSession();
    const attempts = await Promise.all([
      jsonRequest("/api/v1/accounts/refresh", { refreshToken: session.refreshToken }),
      jsonRequest("/api/v1/accounts/refresh", { refreshToken: session.refreshToken }),
    ]);
    expect(attempts.map(response => response.status).sort()).toEqual([200, 401]);
    const winner = attempts.find(response => response.status === 200)!;
    const rotated = await winner.json() as { refreshToken: string };
    expect(rotated.refreshToken).not.toBe(session.refreshToken);
    expect((await jsonRequest("/api/v1/accounts/refresh", { refreshToken: session.refreshToken })).status).toBe(401);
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
});
