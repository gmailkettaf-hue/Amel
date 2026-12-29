import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { ulid } from "ulid";
import type { Env } from "../../../types";
import { app } from "../../../index";
import { createOpaqueToken, hashOpaqueToken, signAccessToken } from "../../accounts/services/crypto";

const workerEnv: Env = {
  DB: env.DB,
  APP_ENV: "test",
  JWT_SECRET: "admin-route-test-secret-with-32-characters",
  AUTH_PEPPER: "admin-route-test-pepper-with-32-characters",
};

async function createActor(roles: string[]) {
  const id = ulid();
  const now = Date.now();
  const refreshToken = createOpaqueToken();
  const sessionId = ulid();
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO users(id,phone,email,display_name,status,created_at,updated_at) VALUES(?,NULL,?,?,'active',?,?)",
    ).bind(id, `${id}@example.invalid`, "Admin route test user", now, now),
    ...roles.map(role => env.DB.prepare(
      "INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,?,?)",
    ).bind(id, role, now)),
    env.DB.prepare(
      "INSERT INTO sessions(id,user_id,refresh_token_hash,expires_at,created_at,last_used_at,ip,user_agent) VALUES(?,?,?,?,?,?,?,?)",
    ).bind(sessionId, id, await hashOpaqueToken(refreshToken), now + 86_400_000, now, now, "127.0.0.1", "admin-route-test"),
  ]);
  const access = await signAccessToken(id, roles, workerEnv.JWT_SECRET, now, sessionId);
  return { id, token: access.token };
}

function request(path: string, method: string, token?: string, body?: unknown) {
  return app.request(path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }, workerEnv);
}

describe("Admin HTTP routes", () => {
  it("requires an administrator and keeps account listing super-admin-only", async () => {
    expect((await request("/api/v1/admin/metrics", "GET")).status).toBe(401);

    const customer = await createActor(["customer"]);
    expect((await request("/api/v1/admin/metrics", "GET", customer.token)).status).toBe(403);

    const admin = await createActor(["admin"]);
    const metrics = await request("/api/v1/admin/metrics", "GET", admin.token);
    expect(metrics.status).toBe(200);
    expect(await metrics.json()).toMatchObject({
      users: { total: expect.any(Number), active: expect.any(Number), suspended: expect.any(Number) },
      moderation: { total: expect.any(Number), pending: expect.any(Number) },
      outbox: { pending: expect.any(Number), failed: expect.any(Number), deadLetters: expect.any(Number) },
    });
    expect((await request("/api/v1/admin/users", "GET", admin.token)).status).toBe(403);
  }, 20_000);

  it("records moderation decisions and rejects changes after a case is closed", async () => {
    const admin = await createActor(["admin"]);
    const reporter = await createActor(["customer"]);
    const created = await request("/api/v1/admin/moderation", "POST", admin.token, {
      targetType: "user",
      targetId: reporter.id,
      reason: "Review reported account activity",
    });
    expect(created.status).toBe(201);
    const moderation = await created.json() as { id: string; status: string };
    expect(moderation.status).toBe("pending");

    const listed = await request("/api/v1/admin/moderation", "GET", admin.token);
    expect(listed.status).toBe(200);
    expect(await listed.json()).toMatchObject({
      cases: expect.arrayContaining([expect.objectContaining({ id: moderation.id, status: "pending" })]),
    });

    const reviewing = await request(`/api/v1/admin/moderation/${moderation.id}`, "PATCH", admin.token, {
      status: "reviewing",
      reason: "Investigation started",
    });
    expect(reviewing.status).toBe(204);

    const resolved = await request(`/api/v1/admin/moderation/${moderation.id}`, "PATCH", admin.token, {
      status: "resolved",
      reason: "Report reviewed and resolved",
    });
    expect(resolved.status).toBe(204);

    const closedCase = await env.DB.prepare("SELECT status FROM moderation_queue WHERE id=?")
      .bind(moderation.id).first<{ status: string }>();
    expect(closedCase?.status).toBe("resolved");

    const rejected = await request(`/api/v1/admin/moderation/${moderation.id}`, "PATCH", admin.token, {
      status: "dismissed",
      reason: "Attempt to reopen a closed case",
    });
    expect(rejected.status).toBe(409);

    const actions = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM admin_actions_log WHERE target_id=?",
    ).bind(reporter.id).first<{ count: number }>();
    expect(actions?.count).toBe(3);
  }, 20_000);

  it("allows only a super administrator to change account roles and status", async () => {
    const superAdmin = await createActor(["super_admin"]);
    const admin = await createActor(["admin"]);
    const target = await createActor(["customer"]);

    const denied = await request(`/api/v1/admin/users/${target.id}/roles`, "PATCH", admin.token, {
      roles: ["artisan"],
      reason: "Role change",
    });
    expect(denied.status).toBe(403);

    const changedRoles = await request(`/api/v1/admin/users/${target.id}/roles`, "PATCH", superAdmin.token, {
      roles: ["artisan"],
      reason: "Verified artisan account",
    });
    expect(changedRoles.status).toBe(200);
    expect(await changedRoles.json()).toMatchObject({ id: target.id, roles: ["artisan"], changed: true });

    const changedStatus = await request(`/api/v1/admin/users/${target.id}/status`, "PATCH", superAdmin.token, {
      status: "suspended",
      reason: "Policy review",
    });
    expect(changedStatus.status).toBe(200);
    expect(await changedStatus.json()).toMatchObject({ id: target.id, status: "suspended", changed: true });

    const persisted = await env.DB.prepare("SELECT status FROM users WHERE id=?")
      .bind(target.id).first<{ status: string }>();
    const persistedRoles = await env.DB.prepare("SELECT role FROM user_roles WHERE user_id=? ORDER BY role")
      .bind(target.id).all<{ role: string }>();
    expect(persisted?.status).toBe("suspended");
    expect(persistedRoles.results.map(row => row.role)).toEqual(["artisan"]);

    const selfSuspend = await request(`/api/v1/admin/users/${superAdmin.id}/status`, "PATCH", superAdmin.token, {
      status: "suspended",
      reason: "Self suspension must be blocked",
    });
    expect(selfSuspend.status).toBe(403);
  }, 20_000);
});
