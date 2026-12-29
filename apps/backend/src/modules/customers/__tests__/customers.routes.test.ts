import { beforeEach, describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { ulid } from "ulid";
import { app } from "../../../index";
import type { Env } from "../../../types";
import { signAccessToken } from "../../accounts";

const workerEnv: Env = {
  DB: env.DB,
  APP_ENV: "test",
  JWT_SECRET: "workers-vitest-test-secret-32-characters-minimum",
  AUTH_PEPPER: "workers-vitest-test-pepper-32-characters-minimum",
};

async function setupCustomer(userId: string) {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM customer_addresses WHERE customer_id = ?").bind(userId),
    env.DB.prepare("DELETE FROM customer_profiles WHERE user_id = ?").bind(userId),
    env.DB.prepare("DELETE FROM user_roles WHERE user_id = ?").bind(userId),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId),
    env.DB.prepare("DELETE FROM users WHERE id = ?").bind(userId),
    env.DB.prepare("INSERT INTO users (id, phone, display_name, status, created_at, updated_at) VALUES (?, ?, 'Customer Test', 'active', 1, 1)").bind(userId, "+213551234567"),
    env.DB.prepare("INSERT INTO user_roles (user_id, role, assigned_at) VALUES (?, 'customer', 1)").bind(userId),
  ]);
  const sessionId = ulid();
  const now = Date.now();
  await env.DB.prepare("INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, created_at, last_used_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(sessionId, userId, "test-" + sessionId, now + 86_400_000, now, now, "127.0.0.1", "customer-test").run();
  const token = await signAccessToken(userId, ["customer"], workerEnv.JWT_SECRET, now, sessionId);
  return token.token;
}

function jsonRequest(path: string, method: string, body: unknown, token: string) {
  return app.request(path, {
    method,
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }, workerEnv);
}

describe("Customers routes", () => {
  const userId = "01ARZ3NDEKTSV4RRFFQ69G5FC1";
  let token = "";

  beforeEach(async () => {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM customer_addresses"),
      env.DB.prepare("DELETE FROM customer_profiles"),
      env.DB.prepare("DELETE FROM _outbox"),
      env.DB.prepare("DELETE FROM users WHERE id = ?").bind(userId),
    ]);
    token = await setupCustomer(userId);
  });

  it("reads and updates the customer profile", async () => {
    const read = await app.request("/api/v1/customers/me", {
      headers: { Authorization: "Bearer " + token },
    }, workerEnv);
    expect(read.status).toBe(200);
    expect((await read.json() as { preferredLanguage: string }).preferredLanguage).toBe("ar");

    const update = await jsonRequest("/api/v1/customers/me", "PATCH", {
      preferredLanguage: "fr",
      bio: "Client de test",
    }, token);
    expect(update.status).toBe(200);
    expect((await update.json() as { bio: string }).bio).toBe("Client de test");
  });

  it("creates, updates, lists and deletes owned addresses", async () => {
    const created = await jsonRequest("/api/v1/customers/me/addresses", "POST", {
      label: "Maison",
      commune: "El Eulma",
      addressLine: "Rue principale, bâtiment 12",
      latitude: 36.15,
      longitude: 5.69,
      isDefault: true,
    }, token);
    expect(created.status).toBe(201);
    const id = (await created.json() as { id: string }).id;

    const list = await app.request("/api/v1/customers/me/addresses", {
      headers: { Authorization: "Bearer " + token },
    }, workerEnv);
    expect(list.status).toBe(200);
    expect((await list.json() as { addresses: unknown[] }).addresses).toHaveLength(1);

    const update = await jsonRequest("/api/v1/customers/me/addresses/" + id, "PATCH", {
      label: "Maison principale",
    }, token);
    expect(update.status).toBe(204);

    const remove = await app.request("/api/v1/customers/me/addresses/" + id, {
      method: "DELETE",
      headers: { Authorization: "Bearer " + token },
    }, workerEnv);
    expect(remove.status).toBe(204);

    const missing = await app.request("/api/v1/customers/me/addresses/" + id, {
      method: "DELETE",
      headers: { Authorization: "Bearer " + token },
    }, workerEnv);
    expect(missing.status).toBe(404);
  });

  it("rejects invalid payloads and non-customer access", async () => {
    const invalid = await jsonRequest("/api/v1/customers/me/addresses", "POST", {
      label: "x",
      commune: "El Eulma",
      addressLine: "Rue principale",
      latitude: 200,
      isDefault: true,
    }, token);
    expect(invalid.status).toBe(422);

    await env.DB.prepare("UPDATE user_roles SET role = 'artisan' WHERE user_id = ?").bind(userId).run();
    const artisanSession = ulid();
    const artisanNow = Date.now();
    await env.DB.prepare("INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, created_at, last_used_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(artisanSession, userId, "test-" + artisanSession, artisanNow + 86_400_000, artisanNow, artisanNow, "127.0.0.1", "customer-test").run();
    const artisan = await signAccessToken(userId, ["artisan"], workerEnv.JWT_SECRET, artisanNow, artisanSession);
    const forbidden = await app.request("/api/v1/customers/me", {
      headers: { Authorization: "Bearer " + artisan.token },
    }, workerEnv);
    expect(forbidden.status).toBe(403);
  });
});
