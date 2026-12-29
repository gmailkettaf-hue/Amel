import { beforeEach, describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { ulid } from "ulid";
import { app } from "../../../index";
import type { Env } from "../../../types";
import { signAccessToken } from "../../accounts";

const workerEnv: Env = { DB: env.DB, APP_ENV: "test", JWT_SECRET: "workers-vitest-test-secret-32-characters-minimum", AUTH_PEPPER: "workers-vitest-test-pepper-32-characters-minimum" };
const userId = "01ARZ3NDEKTSV4RRFFQ69G5FD1";
const adminId = "01ARZ3NDEKTSV4RRFFQ69G5FD2";

describe("Artisans routes", () => {
  let token = "";
  let adminToken = "";
  beforeEach(async () => {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM artisan_profile_review_history WHERE artisan_id = ? OR actor_id = ?").bind(userId, adminId),
      env.DB.prepare("DELETE FROM artisan_service_offerings WHERE artisan_id = ?").bind(userId),
      env.DB.prepare("DELETE FROM artisan_profiles WHERE user_id = ?").bind(userId),
      env.DB.prepare("DELETE FROM user_roles WHERE user_id IN (?, ?)").bind(userId, adminId),
      env.DB.prepare("DELETE FROM sessions WHERE user_id IN (?, ?)").bind(userId, adminId),
      env.DB.prepare("DELETE FROM users WHERE id IN (?, ?)").bind(userId, adminId),
      env.DB.prepare("INSERT INTO users (id, phone, display_name, status, created_at, updated_at) VALUES (?, ?, 'Artisan Test', 'active', 1, 1)").bind(userId, "+213551234568"),
      env.DB.prepare("INSERT INTO users (id, phone, display_name, status, created_at, updated_at) VALUES (?, ?, 'Admin Test', 'active', 1, 1)").bind(adminId, "+213551234569"),
      env.DB.prepare("INSERT INTO user_roles (user_id, role, assigned_at) VALUES (?, 'artisan', 1)").bind(userId),
      env.DB.prepare("INSERT INTO user_roles (user_id, role, assigned_at) VALUES (?, 'admin', 1)").bind(adminId),
      env.DB.prepare("UPDATE artisan_profiles SET commune = 'El Eulma' WHERE user_id = ?").bind(userId),
    ]);
    const now = Date.now();
    const artisanSession = ulid();
    const adminSession = ulid();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, created_at, last_used_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(artisanSession, userId, "test-" + artisanSession, now + 86_400_000, now, now, "127.0.0.1", "artisan-test"),
      env.DB.prepare("INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, created_at, last_used_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(adminSession, adminId, "test-" + adminSession, now + 86_400_000, now, now, "127.0.0.1", "artisan-test"),
    ]);
    token = (await signAccessToken(userId, ["artisan"], workerEnv.JWT_SECRET, now, artisanSession)).token;
    adminToken = (await signAccessToken(adminId, ["admin"], workerEnv.JWT_SECRET, now, adminSession)).token;
  });
  it("accepts directory-backed IDs when resolving public artisan profiles", async () => {
    const response = await app.request("/api/v1/artisans/directory-310-001/profile", {}, workerEnv);
    // The seeded directory fixture is public and has active offerings.
    expect(response.status).toBe(200);
    const body = await response.json() as { artisan: { user_id: string }; offerings: unknown[] };
    expect(body.artisan.user_id).toBe("directory-310-001");
    expect(body.offerings.length).toBeGreaterThan(0);
  });

  it("returns an approved public profile even when it has no active offerings", async () => {
    await env.DB.prepare("UPDATE artisan_profiles SET approval_status='approved', is_available=1 WHERE user_id=?").bind(userId).run();
    const response = await app.request("/api/v1/artisans/" + userId + "/profile", {}, workerEnv);
    expect(response.status).toBe(200);
    const body = await response.json() as { artisan: { user_id: string }; offerings: unknown[] };
    expect(body.artisan.user_id).toBe(userId);
    expect(body.offerings).toHaveLength(0);
  });

  it("updates profile and rejects unpaired coordinates", async () => {
    const ok = await app.request("/api/v1/artisans/me", { method: "PATCH", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ bio: "Plumbing", yearsExperience: 8 }) }, workerEnv);
    expect(ok.status).toBe(200);
    const bad = await app.request("/api/v1/artisans/me", { method: "PATCH", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ latitude: 36.1 }) }, workerEnv);
    expect(bad.status).toBe(422);
  });
  it("keeps pending profiles private until Admin approval", async () => {
    const created = await app.request("/api/v1/artisans/me/offerings", {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ categoryId: "01ARZ3NDEKTSV4RRFFQ69G5F01", title: "Plumbing repair", priceType: "quote" }),
    }, workerEnv);
    expect(created.status).toBe(201);
    const hidden = await app.request("/api/v1/artisans?commune=El%20Eulma&categoryId=01ARZ3NDEKTSV4RRFFQ69G5F01", {}, workerEnv);
    expect((await hidden.json() as { artisans: unknown[] }).artisans).toHaveLength(0);
    const queue = await app.request("/api/v1/admin/artisans/review-queue", { headers: { Authorization: "Bearer " + adminToken } }, workerEnv);
    expect(queue.status).toBe(200);
    expect((await queue.json() as { items: Array<{userId:string}> }).items.map(item=>item.userId)).toContain(userId);
    const approved = await app.request("/api/v1/admin/artisans/" + userId + "/review", {
      method: "PATCH", headers: { Authorization: "Bearer " + adminToken, "Content-Type": "application/json" },
      body: JSON.stringify({ decision: "approve" }),
    }, workerEnv);
    expect(approved.status).toBe(200);
    expect((await approved.json() as { approvalStatus: string }).approvalStatus).toBe("approved");
    const history = await app.request("/api/v1/admin/artisans/" + userId + "/review-history", { headers: { Authorization: "Bearer " + adminToken } }, workerEnv);
    expect((await history.json() as { history: unknown[] }).history).toHaveLength(1);
    const visible = await app.request("/api/v1/artisans?commune=El%20Eulma&categoryId=01ARZ3NDEKTSV4RRFFQ69G5F01", {}, workerEnv);
    expect((await visible.json() as { artisans: unknown[] }).artisans).toHaveLength(1);
  });

  it("requires a rejection reason and lets artisans resubmit rejected profiles", async () => {
    const rejectedWithoutReason = await app.request("/api/v1/admin/artisans/" + userId + "/review", {
      method: "PATCH", headers: { Authorization: "Bearer " + adminToken, "Content-Type": "application/json" },
      body: JSON.stringify({ decision: "reject" }),
    }, workerEnv);
    expect(rejectedWithoutReason.status).toBe(422);
    const rejected = await app.request("/api/v1/admin/artisans/" + userId + "/review", {
      method: "PATCH", headers: { Authorization: "Bearer " + adminToken, "Content-Type": "application/json" },
      body: JSON.stringify({ decision: "reject", reason: "يرجى استكمال بيانات الخبرة" }),
    }, workerEnv);
    expect(rejected.status).toBe(200);
    expect((await rejected.json() as { approvalStatus: string }).approvalStatus).toBe("rejected");
    const submitted = await app.request("/api/v1/artisans/me/submit", { method: "POST", headers: { Authorization: "Bearer " + token } }, workerEnv);
    expect(submitted.status).toBe(200);
    expect((await submitted.json() as { approvalStatus: string }).approvalStatus).toBe("pending");
    const publicSearch = await app.request("/api/v1/artisans?commune=El%20Eulma", {}, workerEnv);
    expect((await publicSearch.json() as { artisans: unknown[] }).artisans).toHaveLength(0);
  });

  it("enforces artisan role and validates offerings", async () => {
    await env.DB.prepare("DELETE FROM user_roles WHERE user_id = ?").bind(userId).run();
    await env.DB.prepare("INSERT INTO user_roles (user_id, role, assigned_at) VALUES (?, 'customer', 1)").bind(userId).run();
    const customerSession = ulid();
    const customerNow = Date.now();
    await env.DB.prepare("INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, created_at, last_used_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(customerSession, userId, "test-" + customerSession, customerNow + 86_400_000, customerNow, customerNow, "127.0.0.1", "artisan-test").run();
    const customer = (await signAccessToken(userId, ["customer"], workerEnv.JWT_SECRET, customerNow, customerSession)).token;
    const denied = await app.request("/api/v1/artisans/me", { headers: { Authorization: "Bearer " + customer } }, workerEnv);
    expect(denied.status).toBe(403);
    await env.DB.prepare("UPDATE user_roles SET role = 'artisan' WHERE user_id = ?").bind(userId).run();
    const invalid = await app.request("/api/v1/artisans/me/offerings", { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ categoryId: "bad", title: "x" }) }, workerEnv);
    expect(invalid.status).toBe(422);
  });
});