import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { ulid } from "ulid";
import type { Env } from "../../../types";
import { app } from "../../../index";
import { createOpaqueToken, hashOpaqueToken, signAccessToken } from "../../accounts/services/crypto";

const workerEnv: Env = {
  DB: env.DB,
  APP_ENV: "test",
  JWT_SECRET: "notifications-route-test-secret-32-characters",
  AUTH_PEPPER: "notifications-route-test-pepper-32-characters",
};

async function createActor() {
  const id = ulid();
  const now = Date.now();
  const refreshToken = createOpaqueToken();
  const sessionId = ulid();
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO users(id,phone,email,display_name,status,created_at,updated_at) VALUES(?,NULL,?,?,'active',?,?)",
    ).bind(id, `${id}@example.invalid`, "Notification test user", now, now),
    env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'customer',?)").bind(id, now),
    env.DB.prepare(
      "INSERT INTO sessions(id,user_id,refresh_token_hash,expires_at,created_at,last_used_at,ip,user_agent) VALUES(?,?,?,?,?,?,?,?)",
    ).bind(sessionId, id, await hashOpaqueToken(refreshToken), now + 86_400_000, now, now, "127.0.0.1", "notifications-route-test"),
  ]);
  const access = await signAccessToken(id, ["customer"], workerEnv.JWT_SECRET, now, sessionId);
  return { id, token: access.token };
}

function request(path: string, method: string, token?: string) {
  return app.request(path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
    },
  }, workerEnv);
}

describe("Notifications HTTP routes", () => {
  it("requires an authenticated Amal account", async () => {
    expect((await request("/api/v1/notifications", "GET")).status).toBe(401);
    const actor = await createActor();
    expect((await request("/api/v1/notifications", "GET", actor.token)).status).toBe(200);
  }, 20_000);

  it("lists and counts only the signed-in user's notifications", async () => {
    const first = await createActor();
    const second = await createActor();
    const firstNotificationId = ulid();
    const secondNotificationId = ulid();
    const now = Date.now();

    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO notifications(id,user_id,event_id,type,title,body,data_json,created_at) VALUES(?,?,?,?,?,?,?,?)",
      ).bind(firstNotificationId, first.id, ulid(), "Requests.Created", "Request update", "Your request was received", "{}", now),
      env.DB.prepare(
        "INSERT INTO notifications(id,user_id,event_id,type,title,body,data_json,created_at) VALUES(?,?,?,?,?,?,?,?)",
      ).bind(secondNotificationId, second.id, ulid(), "Quotes.Created", "Quote update", "A quote is ready", "{}", now + 1),
    ]);

    const listed = await request("/api/v1/notifications", "GET", first.token);
    expect(listed.status).toBe(200);
    const payload = await listed.json() as { notifications: Array<{ id: string; user_id: string }> };
    expect(payload.notifications).toEqual([
      expect.objectContaining({ id: firstNotificationId, user_id: first.id }),
    ]);
    expect(payload.notifications.some(item => item.id === secondNotificationId)).toBe(false);

    const count = await request("/api/v1/notifications/unread-count", "GET", first.token);
    expect(count.status).toBe(200);
    expect(await count.json()).toEqual({ count: 1 });
  }, 20_000);

  it("does not allow one account to mark another account's notification as read", async () => {
    const owner = await createActor();
    const other = await createActor();
    const notificationId = ulid();
    const now = Date.now();
    await env.DB.prepare(
      "INSERT INTO notifications(id,user_id,event_id,type,title,body,data_json,created_at) VALUES(?,?,?,?,?,?,?,?)",
    ).bind(notificationId, other.id, ulid(), "Requests.Created", "Private notification", "Private body", "{}", now).run();

    const denied = await request(`/api/v1/notifications/${notificationId}/read`, "PATCH", owner.token);
    expect(denied.status).toBe(204);
    const unchanged = await env.DB.prepare("SELECT read_at FROM notifications WHERE id=?")
      .bind(notificationId).first<{ read_at: number | null }>();
    expect(unchanged?.read_at).toBeNull();

    const accepted = await request(`/api/v1/notifications/${notificationId}/read`, "PATCH", other.token);
    expect(accepted.status).toBe(204);
    const updated = await env.DB.prepare("SELECT read_at FROM notifications WHERE id=?")
      .bind(notificationId).first<{ read_at: number | null }>();
    expect(updated?.read_at).toEqual(expect.any(Number));
  }, 20_000);
});
