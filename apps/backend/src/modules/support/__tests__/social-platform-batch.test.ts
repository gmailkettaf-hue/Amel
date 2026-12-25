import { describe, expect, it } from "vitest";
import { env } from "cloudflare:test";
import { ulid } from "ulid";
import { app } from "../../../index";
import type { Env } from "../../../types";
import { signAccessToken } from "../../accounts/services/crypto";

const workerEnv: Env = {
  DB: env.DB,
  APP_ENV: "test",
  JWT_SECRET: "workers-vitest-test-secret-32-characters-minimum",
  AUTH_PEPPER: "workers-vitest-test-pepper-32-characters-minimum",
};

async function createUser(role: "customer" | "artisan" | "admin") {
  const id = ulid(), now = Date.now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO users(id,phone,display_name,status,created_at,updated_at) VALUES(?,NULL,?,'active',?,?)")
      .bind(id, role + " batch test", now, now),
    env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,?,?)").bind(id, role, now),
  ]);
  if (role === "artisan") {
    await env.DB.prepare("INSERT INTO artisan_profiles(user_id,display_name,commune,created_at,updated_at) VALUES(?,?,?, ?,?)")
      .bind(id, "Artisan batch test", "El Eulma", now, now).run();
  }
  return { id, token: (await signAccessToken(id, [role], workerEnv.JWT_SECRET)).token };
}

function request(path: string, method: string, token: string, body?: unknown) {
  return app.request(path, {
    method,
    headers: { Authorization: "Bearer " + token, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }, workerEnv);
}

describe("social platform batch", () => {
  it("keeps customer favorites independent from Reels follows", async () => {
    const customer = await createUser("customer");
    const artisan = await createUser("artisan");
    const path = "/api/v1/customers/me/favorites/" + artisan.id;

    expect((await request(path, "POST", customer.token, {})).status).toBe(200);
    expect((await (await request("/api/v1/customers/me/favorites", "GET", customer.token)).json() as { favorites: unknown[] }).favorites).toHaveLength(1);
    expect((await (await request(path, "POST", customer.token, {})).json() as { changed: boolean }).changed).toBe(false);
    expect((await (await request(path, "DELETE", customer.token)).json() as { changed: boolean }).changed).toBe(true);
    expect((await (await request("/api/v1/customers/me/favorites", "GET", customer.token)).json() as { favorites: unknown[] }).favorites).toHaveLength(0);
  });

  it("hides and restores a conversation only for the requesting participant", async () => {
    const customer = await createUser("customer");
    const artisan = await createUser("artisan");
    const conversationId = ulid(), now = Date.now();
    await env.DB.prepare("INSERT INTO conversations(id,request_id,customer_id,artisan_id,created_at) VALUES(?,NULL,?,?,?)")
      .bind(conversationId, customer.id, artisan.id, now).run();

    expect((await request("/api/v1/conversations/" + conversationId + "/hide", "POST", customer.token, {})).status).toBe(200);
    expect((await (await request("/api/v1/conversations", "GET", customer.token)).json() as { conversations: unknown[] }).conversations).toHaveLength(0);
    expect((await (await request("/api/v1/conversations/hidden", "GET", customer.token)).json() as { conversations: unknown[] }).conversations).toHaveLength(1);
    expect((await request("/api/v1/conversations/" + conversationId + "/hide", "DELETE", customer.token)).status).toBe(200);
    expect((await (await request("/api/v1/conversations", "GET", customer.token)).json() as { conversations: unknown[] }).conversations).toHaveLength(1);
    expect((await request("/api/v1/conversations/" + conversationId + "/hide", "POST", artisan.token, {})).status).toBe(200);
    expect((await (await request("/api/v1/conversations", "GET", artisan.token)).json() as { conversations: unknown[] }).conversations).toHaveLength(0);
  });

  it("keeps support history private and enforces case status", async () => {
    const customer = await createUser("customer");
    const admin = await createUser("admin");
    const created = await request("/api/v1/support/cases", "POST", customer.token, { subject: "Account assistance", body: "I need help with my account." });
    expect(created.status).toBe(201);
    const caseId = (await created.json() as { id: string }).id;

    expect((await request("/api/v1/support/cases/" + caseId + "/messages", "GET", customer.token)).status).toBe(200);
    expect((await request("/api/v1/admin/support/cases", "GET", admin.token)).status).toBe(200);
    expect((await request("/api/v1/admin/support/cases/" + caseId + "/messages", "POST", admin.token, { body: "We are reviewing your request." })).status).toBe(201);
    expect((await request("/api/v1/support/cases/" + caseId + "/messages", "POST", customer.token, { body: "Thank you." })).status).toBe(201);
    expect((await request("/api/v1/admin/support/cases/" + caseId + "/status", "PATCH", admin.token, { status: "resolved" })).status).toBe(200);
    const audit = await request("/api/v1/admin/support/cases/" + caseId + "/status-history", "GET", admin.token);
    expect((await audit.json() as { history: unknown[] }).history).toHaveLength(3);
    expect((await request("/api/v1/support/cases/" + caseId + "/messages", "POST", customer.token, { body: "One more detail." })).status).toBe(409);
  });
});
