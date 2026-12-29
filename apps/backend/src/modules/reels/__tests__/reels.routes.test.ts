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

let customerId = "", artisanId = "", adminId = "";
let publishedReelId = "", secondReelId = "", pendingReelId = "";
let publishedMediaId = "", secondMediaId = "", draftMediaId = "", waitingMediaId = "";
let customerToken = "", artisanToken = "", adminToken = "";

async function token(userId: string, roles: string[]) {
  const sessionId = ulid();
  const now = Date.now();
  await env.DB.prepare("INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, created_at, last_used_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(sessionId, userId, "test-" + sessionId, now + 86_400_000, now, now, "127.0.0.1", "reels-test").run();
  return (await signAccessToken(userId, roles, workerEnv.JWT_SECRET, now, sessionId)).token;
}

function headers(accessToken?: string): Record<string, string> {
  return accessToken ? { Authorization: "Bearer " + accessToken } : {};
}

function send(path: string, method: string, accessToken: string, body?: unknown, envOverride: Env = workerEnv, extraHeaders: Record<string, string> = {}) {
  return app.request(path, {
    method,
    headers: { ...headers(accessToken), ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...extraHeaders },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }, envOverride);
}

function get(path: string, accessToken?: string, envOverride: Env = workerEnv) {
  return app.request(path, { headers: headers(accessToken) }, envOverride);
}

describe("Reels HTTP routes", () => {
  beforeEach(async () => {
    customerId = ulid();
    artisanId = ulid();
    adminId = ulid();
    publishedReelId = ulid();
    secondReelId = ulid();
    pendingReelId = ulid();
    publishedMediaId = ulid();
    secondMediaId = ulid();
    draftMediaId = ulid();
    waitingMediaId = ulid();
    const now = Date.now();

    await env.DB.batch([
      env.DB.prepare("INSERT INTO users(id,phone,display_name,status,created_at,updated_at) VALUES(?,?,?,'active',?,?)")
        .bind(customerId, "+21355" + customerId.slice(-8), "Reels Customer", now, now),
      env.DB.prepare("INSERT INTO users(id,phone,display_name,status,created_at,updated_at) VALUES(?,?,?,'active',?,?)")
        .bind(artisanId, "+21355" + artisanId.slice(-8), "Reels Artisan", now, now),
      env.DB.prepare("INSERT INTO users(id,phone,display_name,status,created_at,updated_at) VALUES(?,?,?,'active',?,?)")
        .bind(adminId, "+21355" + adminId.slice(-8), "Reels Admin", now, now),
      env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'customer',?)").bind(customerId, now),
      env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'artisan',?)").bind(artisanId, now),
      env.DB.prepare("INSERT OR IGNORE INTO artisan_profiles(user_id,display_name,commune,created_at,updated_at) VALUES(?,'Reels Artisan','سطيف',?,?)").bind(artisanId, now, now),
      env.DB.prepare("UPDATE artisan_profiles SET approval_status='approved',is_available=1 WHERE user_id=?").bind(artisanId),
      env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'admin',?)").bind(adminId, now),
      env.DB.prepare("INSERT INTO media_assets(id,owner_id,provider,provider_upload_id,status,created_at,updated_at) VALUES(?,?,'mux',?,'ready',?,?)")
        .bind(publishedMediaId, artisanId, ulid(), now, now),
      env.DB.prepare("INSERT INTO media_assets(id,owner_id,provider,provider_upload_id,status,created_at,updated_at) VALUES(?,?,'mux',?,'ready',?,?)")
        .bind(secondMediaId, artisanId, ulid(), now, now),
      env.DB.prepare("INSERT INTO media_assets(id,owner_id,provider,provider_upload_id,status,created_at,updated_at) VALUES(?,?,'mux',?,'ready',?,?)")
        .bind(draftMediaId, artisanId, ulid(), now, now),
      env.DB.prepare("INSERT INTO media_assets(id,owner_id,provider,provider_upload_id,status,created_at,updated_at) VALUES(?,?,'mux',?,'waiting',?,?)")
        .bind(waitingMediaId, artisanId, ulid(), now, now),
      env.DB.prepare("INSERT INTO reels(id,publisher_type,publisher_id,created_by,media_asset_id,caption,publication_state,distribution_state,is_free,is_active,published_at,created_at,updated_at) VALUES(?,'artisan',?,?,?,'Public Reel','published','active',0,1,?,?,?)")
        .bind(publishedReelId, artisanId, artisanId, publishedMediaId, now, now, now),
      env.DB.prepare("INSERT INTO reels(id,publisher_type,publisher_id,created_by,media_asset_id,caption,publication_state,distribution_state,is_free,is_active,published_at,created_at,updated_at) VALUES(?,'artisan',?,?,?,'Second Reel','published','active',0,1,?,?,?)")
        .bind(secondReelId, artisanId, artisanId, secondMediaId, now - 1000, now - 1000, now - 1000),
      env.DB.prepare("INSERT INTO reels(id,publisher_type,publisher_id,created_by,media_asset_id,caption,publication_state,distribution_state,is_free,is_active,created_at,updated_at) VALUES(?,'artisan',?,?,?,'Pending Reel','pending_review','paused',0,0,?,?)")
        .bind(pendingReelId, artisanId, artisanId, secondMediaId, now, now),
      env.DB.prepare("INSERT INTO reels_feed(reel_id,publisher_type,publisher_id,media_asset_id,caption,published_at,distribution_ends_at,created_at) VALUES(?,'artisan',?,?, 'Public Reel', ?,NULL,?)")
        .bind(publishedReelId, artisanId, publishedMediaId, now, now),
      env.DB.prepare("INSERT INTO reels_feed(reel_id,publisher_type,publisher_id,media_asset_id,caption,published_at,distribution_ends_at,created_at) VALUES(?,'artisan',?,?, 'Second Reel', ?,NULL,?)")
        .bind(secondReelId, artisanId, secondMediaId, now - 1000, now - 1000),
    ]);

    customerToken = await token(customerId, ["customer"]);
    artisanToken = await token(artisanId, ["artisan"]);
    adminToken = await token(adminId, ["admin"]);
  });

  it("serves the public feed and exercises engagement, follows and moderation", async () => {
    const firstPage = await get("/api/v1/reels/feed?limit=1");
    expect(firstPage.status).toBe(200);
    const firstPageBody = await firstPage.json() as { items: Array<{ reel_id: string }>; nextCursor: string | null };
    expect(firstPageBody.items).toHaveLength(1);
    expect(firstPageBody.items[0].reel_id).toBe(publishedReelId);
    expect(firstPageBody.nextCursor).toBeTruthy();

    const secondPage = await get("/api/v1/reels/feed?limit=1&cursor=" + encodeURIComponent(firstPageBody.nextCursor!));
    expect((await secondPage.json() as { items: Array<{ reel_id: string }> }).items[0].reel_id).toBe(secondReelId);
    expect((await get("/api/v1/reels/" + publishedReelId)).status).toBe(200);
    expect((await get("/api/v1/reels/" + publishedReelId + "/comments")).status).toBe(200);
    expect((await get("/api/v1/reels/not-a-ulid")).status).toBe(422);

    const liked = await send("/api/v1/reels/" + publishedReelId + "/like", "POST", customerToken, {});
    expect((await liked.json() as { liked: boolean; changed: boolean })).toEqual({ liked: true, changed: true });
    const duplicateLike = await send("/api/v1/reels/" + publishedReelId + "/like", "POST", customerToken, {});
    expect((await duplicateLike.json() as { changed: boolean }).changed).toBe(false);
    const unlike = await send("/api/v1/reels/" + publishedReelId + "/like", "DELETE", customerToken);
    expect((await unlike.json() as { changed: boolean }).changed).toBe(true);

    const firstView = await send("/api/v1/reels/" + publishedReelId + "/view", "POST", customerToken, {});
    expect((await firstView.json() as { recorded: boolean }).recorded).toBe(true);
    const repeatedView = await send("/api/v1/reels/" + publishedReelId + "/view", "POST", customerToken, {});
    expect((await repeatedView.json() as { recorded: boolean }).recorded).toBe(false);

    const comment = await send("/api/v1/reels/" + publishedReelId + "/comments", "POST", customerToken, { body: "Useful work" });
    expect(comment.status).toBe(201);
    expect((await (await get("/api/v1/reels/" + publishedReelId + "/comments")).json() as { comments: unknown[] }).comments).toHaveLength(1);

    const report = await send("/api/v1/reels/" + publishedReelId + "/report", "POST", customerToken, { reason: "spam", details: "Repeated content" });
    expect(report.status).toBe(201);
    const reportId = (await report.json() as { id: string }).id;
    expect((await send("/api/v1/reels/" + publishedReelId + "/report", "POST", customerToken, { reason: "spam" })).status).toBe(409);

    expect((await send("/api/v1/reels/follow/artisan/" + artisanId, "POST", customerToken, {})).status).toBe(200);
    expect((await get("/api/v1/reels/following", customerToken)).status).toBe(200);
    expect((await send("/api/v1/reels/follow/artisan/" + customerId, "POST", customerToken, {})).status).toBe(400);
    expect((await send("/api/v1/reels/follow/artisan/" + ulid(), "POST", customerToken, {})).status).toBe(404);
    expect((await send("/api/v1/reels/follow/artisan/" + artisanId, "DELETE", customerToken)).status).toBe(200);

    const directoryArtisanId = "directory-310-999";
    const directoryCreatedAt = Date.now();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO users(id,phone_legacy,phone,display_name,status,created_at,updated_at) VALUES(?,?,NULL,?,'active',?,?)")
        .bind(directoryArtisanId, "directory-test:" + directoryArtisanId, "Directory Artisan", directoryCreatedAt, directoryCreatedAt),
      env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'artisan',?)")
        .bind(directoryArtisanId, directoryCreatedAt),
      env.DB.prepare("UPDATE artisan_profiles SET approval_status='approved',is_available=1 WHERE user_id=?")
        .bind(directoryArtisanId),
    ]);
    expect((await send("/api/v1/reels/follow/artisan/" + directoryArtisanId, "POST", customerToken, {})).status).toBe(200);
    expect((await send("/api/v1/reels/follow/artisan/" + directoryArtisanId, "DELETE", customerToken)).status).toBe(200);

    const pending = await get("/api/v1/admin/reels/pending", adminToken);
    expect(pending.status).toBe(200);
    expect((await pending.json() as { items: Array<{ id: string }> }).items.map(item => item.id)).toContain(pendingReelId);
    const reports = await get("/api/v1/admin/reels/reports", adminToken);
    expect((await reports.json() as { items: Array<{ id: string }> }).items.map(item => item.id)).toContain(reportId);
    expect((await send("/api/v1/admin/reels/reports/" + reportId + "/review", "PATCH", adminToken, { status: "resolved", note: "Reviewed" })).status).toBe(200);
    expect((await get("/api/v1/admin/reels/moderation-audit", adminToken)).status).toBe(200);

    const approved = await send("/api/v1/admin/reels/" + pendingReelId + "/review", "PATCH", adminToken, { decision: "approve" });
    expect((await approved.json() as { state: string }).state).toBe("published");
    expect((await get("/api/v1/admin/reels/publication-audit", adminToken)).status).toBe(200);
    expect((await send("/api/v1/reels/" + pendingReelId, "DELETE", artisanToken)).status).toBe(204);
    expect((await get("/api/v1/reels/" + pendingReelId)).status).toBe(404);
  });

  it("creates and submits a draft using a ready owned asset", async () => {
    const draft = await send("/api/v1/reels/drafts", "POST", artisanToken, { mediaAssetId: draftMediaId, caption: "Draft for review" });
    expect(draft.status).toBe(201);
    const draftId = (await draft.json() as { id: string }).id;
    const library = await get("/api/v1/reels/me/library", artisanToken);
    expect((await library.json() as { items: Array<{ id: string }> }).items.map(item => item.id)).toContain(draftId);
    const submitted = await send("/api/v1/reels/" + draftId + "/submit", "POST", artisanToken, {});
    expect((await submitted.json() as { state: string }).state).toBe("pending_review");
    const reviewed = await send("/api/v1/admin/reels/" + draftId + "/review", "PATCH", adminToken, { decision: "approve" });
    expect((await reviewed.json() as { state: string }).state).toBe("published");
    expect((await send("/api/v1/reels/" + draftId, "DELETE", artisanToken)).status).toBe(204);
  });

  it("keeps Mux upload endpoints fail-closed until media uploads are enabled", async () => {
    const disabledUpload = await send("/api/v1/reels/uploads", "POST", artisanToken);
    expect(disabledUpload.status).toBe(503);
    const enabledWithoutCredentials: Env = { ...workerEnv, MUX_UPLOADS_ENABLED: "true" };
    expect((await send("/api/v1/reels/uploads", "POST", artisanToken, undefined, enabledWithoutCredentials)).status).toBe(503);
    const enabledWithCredentials: Env = { ...workerEnv, MUX_UPLOADS_ENABLED: "true", MUX_TOKEN_ID: "test-id", MUX_TOKEN_SECRET: "test-secret" };
    expect((await get("/api/v1/reels/uploads/" + publishedMediaId + "/status", artisanToken, enabledWithCredentials)).status).toBe(200);
    expect((await get("/api/v1/reels/uploads/" + waitingMediaId + "/status", artisanToken, enabledWithoutCredentials)).status).toBe(503);
    expect((await get("/api/v1/reels/uploads/" + ulid() + "/status", artisanToken, enabledWithCredentials)).status).toBe(404);
  });
});
