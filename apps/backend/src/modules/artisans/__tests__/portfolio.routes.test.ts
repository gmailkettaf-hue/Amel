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
let customerId = "", artisanId = "", secondCustomerId = "", adminId = "", itemId = "";
let customerToken = "", artisanToken = "", secondCustomerToken = "", adminToken = "";

async function makeToken(id: string, roles: string[]) {
  const sessionId = ulid();
  const now = Date.now();
  await env.DB.prepare("INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, created_at, last_used_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(sessionId, id, "test-" + sessionId, now + 86_400_000, now, now, "127.0.0.1", "portfolio-test").run();
  return (await signAccessToken(id, roles, workerEnv.JWT_SECRET, now, sessionId)).token;
}
function headers(token?: string): Record<string, string> {
  return token ? { Authorization: "Bearer " + token } : {};
}
function send(path: string, method: string, token?: string, body?: unknown) {
  return app.request(path, {
    method,
    headers: { ...headers(token), ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }, workerEnv);
}

describe("Artisan portfolio routes", () => {
  beforeEach(async () => {
    customerId = ulid();
    secondCustomerId = ulid();
    artisanId = ulid();
    adminId = ulid();
    itemId = "portfolio-test-" + ulid().toLowerCase();
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO users(id,phone,display_name,status,created_at,updated_at) VALUES(?,?,?,'active',?,?)")
        .bind(customerId, "+21355" + customerId.slice(-8), "Portfolio Customer", now, now),
      env.DB.prepare("INSERT INTO users(id,phone,display_name,status,created_at,updated_at) VALUES(?,?,?,'active',?,?)")
        .bind(secondCustomerId, "+21355" + secondCustomerId.slice(-8), "Second Customer", now, now),
      env.DB.prepare("INSERT INTO users(id,phone,display_name,status,created_at,updated_at) VALUES(?,?,?,'active',?,?)")
        .bind(artisanId, "+21355" + artisanId.slice(-8), "Portfolio Artisan", now, now),
      env.DB.prepare("INSERT INTO users(id,phone,display_name,status,created_at,updated_at) VALUES(?,?,?,'active',?,?)")
        .bind(adminId, "+21355" + adminId.slice(-8), "Portfolio Admin", now, now),
      env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'customer',?)").bind(customerId, now),
      env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'customer',?)").bind(secondCustomerId, now),
      env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'artisan',?)").bind(artisanId, now),
      env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'admin',?)").bind(adminId, now),
      env.DB.prepare("UPDATE artisan_profiles SET approval_status='approved',is_available=1,commune='سطيف' WHERE user_id=?").bind(artisanId),
      env.DB.prepare("INSERT INTO artisan_portfolio_items(id,artisan_id,media_type,media_url,position,status,created_at,updated_at) VALUES(?,?,'image','/artisans/test.jpg',1,'active',?,?)")
        .bind(itemId, artisanId, now, now),
    ]);
    customerToken = await makeToken(customerId, ["customer"]);
    secondCustomerToken = await makeToken(secondCustomerId, ["customer"]);
    artisanToken = await makeToken(artisanId, ["artisan"]);
    adminToken = await makeToken(adminId, ["admin"]);
  });

  it("lists public portfolio items and supports idempotent likes", async () => {
    const list = await send("/api/v1/artisans/" + artisanId + "/portfolio", "GET");
    expect(list.status).toBe(200);
    expect((await list.json() as { items: Array<{ id: string }> }).items.map(x => x.id)).toContain(itemId);
    expect((await send("/api/v1/artisans/portfolio/" + itemId + "/like", "POST")).status).toBe(401);
    const liked = await send("/api/v1/artisans/portfolio/" + itemId + "/like", "POST", customerToken, {});
    expect(await liked.json()).toEqual({ liked: true, changed: true });
    const duplicate = await send("/api/v1/artisans/portfolio/" + itemId + "/like", "POST", customerToken, {});
    expect(await duplicate.json()).toEqual({ liked: true, changed: false });
    const unliked = await send("/api/v1/artisans/portfolio/" + itemId + "/like", "DELETE", customerToken);
    expect(await unliked.json()).toEqual({ liked: false, changed: true });
  });

  it("creates comments, prevents consecutive duplicates, and limits deletion to the author", async () => {
    const created = await send("/api/v1/artisans/portfolio/" + itemId + "/comments", "POST", customerToken, { body: "عمل ممتاز" });
    expect(created.status).toBe(201);
    const commentId = (await created.json() as { id: string }).id;
    const repeated = await send("/api/v1/artisans/portfolio/" + itemId + "/comments", "POST", customerToken, { body: "عمل ممتاز" });
    expect(repeated.status).toBe(409);
    const secondComment = await send("/api/v1/artisans/portfolio/" + itemId + "/comments", "POST", secondCustomerToken, { body: "تعليق من زبون آخر" });
    expect(secondComment.status).toBe(201);
    const secondCommentId = (await secondComment.json() as { id: string }).id;
    const listed = await send("/api/v1/artisans/portfolio/" + itemId + "/comments", "GET");
    const listedComments = (await listed.json() as { comments: Array<{ id: string; display_name: string }> }).comments;
    expect(listedComments).toEqual(expect.arrayContaining([
      expect.objectContaining({ id:commentId, display_name:"Portfolio Customer" }),
      expect.objectContaining({ id:secondCommentId, display_name:"Second Customer" }),
    ]));
    expect((await send("/api/v1/artisans/portfolio/comments/" + commentId, "DELETE", secondCustomerToken)).status).toBe(404);
    expect((await send("/api/v1/artisans/portfolio/comments/" + commentId, "DELETE", customerToken)).status).toBe(200);
    expect((await send("/api/v1/artisans/portfolio/comments/" + secondCommentId, "DELETE", secondCustomerToken)).status).toBe(200);
    expect((await send("/api/v1/artisans/portfolio/" + itemId + "/comments", "GET")).status).toBe(200);
    expect((await (await send("/api/v1/artisans/portfolio/" + itemId + "/comments", "GET")).json() as { comments: unknown[] }).comments).toHaveLength(0);
  });

  it("lets the owner hide, reorder and delete only their own portfolio items", async () => {
    const denied = await send("/api/v1/artisans/me/portfolio/" + itemId, "PATCH", customerToken, { status: "hidden" });
    expect(denied.status).toBe(403);
    const moved = await send("/api/v1/artisans/me/portfolio/" + itemId, "PATCH", artisanToken, { position: 4, status: "hidden" });
    expect(moved.status).toBe(200);
    expect((await (await send("/api/v1/artisans/" + artisanId + "/portfolio", "GET")).json() as { items: unknown[] }).items).toHaveLength(0);
    const restored = await send("/api/v1/artisans/me/portfolio/" + itemId, "PATCH", artisanToken, { status: "active" });
    expect(restored.status).toBe(200);
    const deleted = await send("/api/v1/artisans/me/portfolio/" + itemId, "DELETE", artisanToken);
    expect(deleted.status).toBe(200);
    expect((await (await send("/api/v1/artisans/" + artisanId + "/portfolio", "GET")).json() as { items: unknown[] }).items).toHaveLength(0);
  });

  it("allows admins to hide, restore and delete comments with an audit trail", async () => {
    const created = await send("/api/v1/artisans/portfolio/" + itemId + "/comments", "POST", customerToken, { body: "تعليق للمراجعة" });
    const commentId = (await created.json() as { id: string }).id;
    const secondCreated = await send("/api/v1/artisans/portfolio/" + itemId + "/comments", "POST", secondCustomerToken, { body: "تعليق آخر للمراجعة" });
    const secondCommentId = (await secondCreated.json() as { id: string }).id;
    const queue = await send("/api/v1/admin/artisan-portfolio/comments", "GET", adminToken);
    const queueItems = (await queue.json() as { items: Array<{ id: string; display_name:string }> }).items;
    expect(queueItems).toEqual(expect.arrayContaining([
      expect.objectContaining({id:commentId,display_name:"Portfolio Customer"}),
      expect.objectContaining({id:secondCommentId,display_name:"Second Customer"}),
    ]));
    const hidden = await send("/api/v1/admin/artisan-portfolio/comments/" + commentId, "PATCH", adminToken, { action: "hide", reason: "محتوى مخالف" });
    expect(hidden.status).toBe(200);
    const remainingAfterHide = (await (await send("/api/v1/artisans/portfolio/" + itemId + "/comments", "GET")).json() as { comments: Array<{ id: string }> }).comments;
    expect(remainingAfterHide.map(comment => comment.id)).toEqual([secondCommentId]);
    const restored = await send("/api/v1/admin/artisan-portfolio/comments/" + commentId, "PATCH", adminToken, { action: "restore" });
    expect(restored.status).toBe(200);
    const deleted = await send("/api/v1/admin/artisan-portfolio/comments/" + commentId, "PATCH", adminToken, { action: "delete" });
    expect(deleted.status).toBe(200);
    const deletedSecond = await send("/api/v1/admin/artisan-portfolio/comments/" + secondCommentId, "PATCH", adminToken, { action: "delete" });
    expect(deletedSecond.status).toBe(200);
    const remainingAfterDelete = (await (await send("/api/v1/artisans/portfolio/" + itemId + "/comments", "GET")).json() as { comments: unknown[] }).comments;
    expect(remainingAfterDelete).toHaveLength(0);
    const audit = await env.DB.prepare("SELECT action FROM artisan_portfolio_moderation_audit WHERE comment_id=? ORDER BY created_at ASC").bind(commentId).all<{ action: string }>();
    expect(audit.results.map(x => x.action)).toEqual(["hide", "restore", "delete"]);
  });

  it("returns public follower counts for an approved artisan", async () => {
    const initial = await send("/api/v1/reels/followers/artisan/" + artisanId + "/count", "GET");
    expect(initial.status).toBe(200);
    expect((await initial.json() as { count: number }).count).toBe(0);
    const followed = await send("/api/v1/reels/follow/artisan/" + artisanId, "POST", customerToken, {});
    expect(followed.status).toBe(200);
    const afterFollow = await send("/api/v1/reels/followers/artisan/" + artisanId + "/count", "GET");
    expect((await afterFollow.json() as { count: number }).count).toBe(1);
    await send("/api/v1/reels/follow/artisan/" + artisanId, "DELETE", customerToken);
    const afterUnfollow = await send("/api/v1/reels/followers/artisan/" + artisanId + "/count", "GET");
    expect((await afterUnfollow.json() as { count: number }).count).toBe(0);
  });

  it("does not expose portfolio items of an unapproved artisan", async () => {
    await env.DB.prepare("UPDATE artisan_profiles SET approval_status='pending' WHERE user_id=?").bind(artisanId).run();
    expect((await send("/api/v1/artisans/" + artisanId + "/portfolio", "GET")).status).toBe(404);
    expect((await send("/api/v1/reels/followers/artisan/" + artisanId + "/count", "GET")).status).toBe(404);
    expect((await send("/api/v1/reels/follow/artisan/" + artisanId, "POST", customerToken, {})).status).toBe(404);
    expect((await send("/api/v1/artisans/portfolio/" + itemId + "/like", "POST", customerToken, {})).status).toBe(404);
  });
});
