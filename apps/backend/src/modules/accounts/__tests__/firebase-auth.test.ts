import { beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "cloudflare:workers";
import { ulid } from "ulid";
import type { Env } from "../../../types";
import { FirebaseAuthService } from "../services/firebase-auth.service";

const workerEnv: Env = {
  DB: env.DB,
  APP_ENV: "test",
  JWT_SECRET: "workers-vitest-test-secret-32-characters-minimum",
  AUTH_PEPPER: "workers-vitest-test-pepper-32-characters-minimum",
  FIREBASE_PROJECT_ID: "amal-production-518812",
  FIREBASE_WEB_API_KEY: "test-firebase-web-api-key",
};
const meta = { ip: "198.51.100.25", userAgent: "AMAL Firebase tests" };
let currentKid = "";

function encodeBase64Url(value: string | Uint8Array): string {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function createSignedToken(pair: CryptoKeyPair, overrides: Record<string, unknown> = {}) {
  const now = Math.floor(Date.now() / 1000);
  const header = encodeBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT", kid: currentKid }));
  const claims = {
    aud: workerEnv.FIREBASE_PROJECT_ID,
    iss: `https://securetoken.google.com/${workerEnv.FIREBASE_PROJECT_ID}`,
    sub: "firebase-user-123",
    user_id: "firebase-user-123",
    email: "firebase-user@example.com",
    email_verified: true,
    iat: now,
    exp: now + 3600,
    auth_time: now,
    ...overrides,
  };
  const payload = encodeBase64Url(JSON.stringify(claims));
  const input = `${header}.${payload}`;
  const bytes = new TextEncoder().encode(input);
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, buffer);
  return { token: `${input}.${encodeBase64Url(new Uint8Array(signature))}`, claims };
}

async function clearDatabase() {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM firebase_auth_attempts"),
    env.DB.prepare("DELETE FROM sessions"),
    env.DB.prepare("DELETE FROM user_roles"),
    env.DB.prepare("DELETE FROM users"),
  ]);
}

describe("Firebase Authentication bridge", () => {
  let pair: CryptoKeyPair;
  let signingJwk: JsonWebKey;
  beforeEach(async () => {
    await clearDatabase();
    const publicExponent = new Uint8Array([1, 0, 1]);
    currentKid = "amal-firebase-test-key-" + ulid();
    const algorithm: RsaHashedKeyGenParams = {
      name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent, hash: "SHA-256",
    };
    pair = await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"]) as CryptoKeyPair;
    signingJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  });

  function mockFirebaseAccount(account: Record<string, unknown>) {
    return vi.spyOn(globalThis, "fetch").mockImplementation(async input => {
      const url = String(input);
      if (url.includes("/jwk/")) {
        return new Response(JSON.stringify({ keys: [{ ...signingJwk, kid: currentKid, use: "sig" }] }), {
          status: 200, headers: { "Cache-Control": "public, max-age=300" },
        });
      }
      if (url.includes("accounts:lookup")) {
        return new Response(JSON.stringify({ users: [account] }), { status: 200 });
      }
      throw new Error("Unexpected Firebase request");
    });
  }

  it("fails closed when the Firebase project ID is missing", async () => {
    const { token } = await createSignedToken(pair);
    const missingProjectEnv = { ...workerEnv, FIREBASE_PROJECT_ID: undefined };
    await expect(
      new FirebaseAuthService(env.DB, missingProjectEnv).createAmalSession(token, meta),
    ).rejects.toThrow("FIREBASE_PROJECT_ID is not configured");
  });

  it("rejects a signed-token payload with a non-object JSON shape before trusting claims", async () => {
    const header = encodeBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT", kid: currentKid }));
    const payload = encodeBase64Url(JSON.stringify(["not", "claims"]));
    const malformedToken = `${header}.${payload}.AA`;
    const fetchMock = vi.spyOn(globalThis, "fetch");
    try {
      await expect(
        new FirebaseAuthService(env.DB, workerEnv).createAmalSession(malformedToken, meta),
      ).rejects.toThrow("Malformed Firebase ID token");
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("creates a customer-only Amal account and a D1 session for a verified Firebase identity", async () => {
    const { token, claims } = await createSignedToken(pair);
    const fetchMock = mockFirebaseAccount({
      localId: claims.sub, email: claims.email, emailVerified: true, disabled: false, validSince: "0",
    });
    try {
      const session = await new FirebaseAuthService(env.DB, workerEnv).createAmalSession(token, meta);
      expect(session.accessToken).toBeTruthy();
      expect(session.user.roles).toEqual(["customer"]);
      const user = await env.DB.prepare(
        "SELECT firebase_uid, email, status FROM users WHERE id = ?",
      ).bind(session.user.id).first<{ firebase_uid: string; email: string; status: string }>();
      expect(user).toEqual({ firebase_uid: claims.sub, email: claims.email, status: "active" });
      const attempts = await env.DB.prepare("SELECT COUNT(*) AS count FROM firebase_auth_attempts")
        .first<{ count: number }>();
      expect(attempts?.count).toBe(1);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("links an existing active Amal account without changing its artisan role or phone", async () => {
    const userId = ulid();
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO users (id, phone, email, display_name, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'active', ?, ?)")
        .bind(userId, "+213551234567", "FIREBASE-USER@example.com", "Existing Artisan", now, now),
      env.DB.prepare("INSERT INTO user_roles (user_id, role, assigned_at) VALUES (?, 'artisan', ?)")
        .bind(userId, now),
    ]);
    const { token, claims } = await createSignedToken(pair);
    const fetchMock = mockFirebaseAccount({
      localId: claims.sub, email: claims.email, emailVerified: true, disabled: false, validSince: "0",
    });
    try {
      const session = await new FirebaseAuthService(env.DB, workerEnv).createAmalSession(token, meta);
      expect(session.user.id).toBe(userId);
      expect(session.user.phone).toBe("+213551234567");
      expect(session.user.roles).toEqual(["artisan"]);
      const linked = await env.DB.prepare("SELECT firebase_uid FROM users WHERE id = ?")
        .bind(userId).first<{ firebase_uid: string }>();
      expect(linked?.firebase_uid).toBe(claims.sub);
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("rejects disabled Firebase accounts before creating an Amal session", async () => {
    const { token, claims } = await createSignedToken(pair);
    const fetchMock = mockFirebaseAccount({
      localId: claims.sub, email: claims.email, emailVerified: true, disabled: true, validSince: "0",
    });
    try {
      await expect(new FirebaseAuthService(env.DB, workerEnv).createAmalSession(token, meta)).rejects.toThrow();
      const users = await env.DB.prepare("SELECT COUNT(*) AS count FROM users").first<{ count: number }>();
      expect(users?.count).toBe(0);
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("rejects Firebase tokens issued before the account revocation boundary", async () => {
    const { token, claims } = await createSignedToken(pair);
    const fetchMock = mockFirebaseAccount({
      localId: claims.sub, email: claims.email, emailVerified: true, disabled: false,
      validSince: String(Number(claims.auth_time) + 1),
    });
    try {
      await expect(new FirebaseAuthService(env.DB, workerEnv).createAmalSession(token, meta)).rejects.toThrow();
      const sessions = await env.DB.prepare("SELECT COUNT(*) AS count FROM sessions").first<{ count: number }>();
      expect(sessions?.count).toBe(0);
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("rejects suspended and pending Amal accounts rather than activating them through Firebase", async () => {
    for (const status of ["suspended", "pending_verification"] as const) {
      await clearDatabase();
      const userId = ulid();
      const now = Date.now();
      await env.DB.prepare("INSERT INTO users (id, phone, email, display_name, status, created_at, updated_at) VALUES (?, NULL, ?, 'Existing', ?, ?, ?)")
        .bind(userId, "firebase-user@example.com", status, now, now).run();
      const { token, claims } = await createSignedToken(pair);
      const fetchMock = mockFirebaseAccount({
        localId: claims.sub, email: claims.email, emailVerified: true, disabled: false, validSince: "0",
      });
      try {
        await expect(new FirebaseAuthService(env.DB, workerEnv).createAmalSession(token, meta)).rejects.toThrow();
        const row = await env.DB.prepare("SELECT status FROM users WHERE id = ?")
          .bind(userId).first<{ status: string }>();
        expect(row?.status).toBe(status);
      } finally {
        fetchMock.mockRestore();
      }
    }
  });
});
