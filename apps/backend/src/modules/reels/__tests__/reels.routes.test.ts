import { beforeEach, describe, expect, it, vi } from "vitest";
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
  return (await signAccessToken(userId, roles, workerEnv.JWT_SECRET)).token;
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
      env.DB.prepare("INSERT INTO r2_media_assets(id,owner_id,media_type,object_key,content_type,size_bytes,status,created_at,updated_at) VALUES(?,?,'reel_video',?,'video/mp4',100,'ready',?,?)")
        .bind(publishedMediaId, artisanId, `test/reels/${publishedMediaId}.mp4`, now, now),
      env.DB.prepare("INSERT INTO r2_media_assets(id,owner_id,media_type,object_key,content_type,size_bytes,status,created_at,updated_at) VALUES(?,?,'reel_video',?,'video/mp4',100,'ready',?,?)")
        .bind(secondMediaId, artisanId, `test/reels/${secondMediaId}.mp4`, now, now),
      env.DB.prepare("INSERT INTO r2_media_assets(id,owner_id,media_type,object_key,content_type,size_bytes,status,created_at,updated_at) VALUES(?,?,'reel_video',?,'video/mp4',100,'ready',?,?)")
        .bind(draftMediaId, artisanId, `test/reels/${draftMediaId}.mp4`, now, now),
      env.DB.prepare("INSERT INTO r2_media_assets(id,owner_id,media_type,object_key,content_type,size_bytes,status,created_at,updated_at) VALUES(?,?,'reel_video',?,'video/mp4',100,'uploading',?,?)")
        .bind(waitingMediaId, artisanId, `test/reels/${waitingMediaId}.mp4`, now, now),
      env.DB.prepare("INSERT INTO reels(id,publisher_type,publisher_id,created_by,media_asset_id,caption,publication_state,distribution_state,is_free,is_active,published_at,created_at,updated_at) VALUES(?,'artisan',?,?,?,'Public Reel','published','active',0,1,?,?,?)")
        .bind(publishedReelId, artisanId, artisanId, publishedMediaId, now - 86_400_000 - 1000, now - 86_400_000 - 1000, now - 86_400_000 - 1000),
      env.DB.prepare("INSERT INTO reels(id,publisher_type,publisher_id,created_by,media_asset_id,caption,publication_state,distribution_state,is_free,is_active,published_at,created_at,updated_at) VALUES(?,'artisan',?,?,?,'Second Reel','published','active',0,1,?,?,?)")
        .bind(secondReelId, artisanId, artisanId, secondMediaId, now - 86_400_000 - 2000, now - 86_400_000 - 2000, now - 86_400_000 - 2000),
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

  it("serves the public feed in admin-priority order and exercises engagement, follows and moderation", async () => {
    const promoted = await send(`/api/v1/admin/reels/${secondReelId}/priority`, "PATCH", adminToken, { priority: 75 });
    expect(promoted.status).toBe(200);
    const firstPage = await get("/api/v1/reels/feed?limit=1");
    expect(firstPage.status).toBe(200);
    const firstPageBody = await firstPage.json() as { items: Array<{ reel_id: string }>; nextCursor: string | null };
    expect(firstPageBody.items).toHaveLength(1);
    expect(firstPageBody.items[0].reel_id).toBe(secondReelId);
    expect(firstPageBody.nextCursor).toBeTruthy();

    const secondPage = await get("/api/v1/reels/feed?limit=1&cursor=" + encodeURIComponent(firstPageBody.nextCursor!));
    expect((await secondPage.json() as { items: Array<{ reel_id: string }> }).items[0].reel_id).toBe(publishedReelId);
    expect((await get("/api/v1/reels/" + publishedReelId)).status).toBe(200);
    expect((await get("/api/v1/reels/" + publishedReelId + "/comments")).status).toBe(200);
    expect((await get("/api/v1/reels/not-a-ulid")).status).toBe(422);
    expect((await get("/api/v1/reels/feed?cursor=9999999999999999:" + publishedReelId)).status).toBe(422);
    expect((await get("/api/v1/reels/feed?cursor=1:not-a-ulid")).status).toBe(422);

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

  it("records public watch sessions with server-time-bounded progress", async () => {
    const started = await send("/api/v1/reels/" + publishedReelId + "/watch-session", "POST", "");
    expect(started.status).toBe(201);
    const { sessionId } = await started.json() as { sessionId: string };
    const startTime = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(startTime + 10000);
    const progress = await app.request("/api/v1/reels/" + publishedReelId + "/watch-session/" + sessionId, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentTime: 9, duration: 10 }),
    }, workerEnv);
    expect(progress.status).toBe(200);
    const metrics = await progress.json() as { accepted: boolean; watchedSeconds: number; completed: boolean };
    expect(metrics.accepted).toBe(true);
    expect(metrics.watchedSeconds).toBeLessThanOrEqual(10);
    expect(metrics.watchedSeconds).toBeGreaterThanOrEqual(8);
    expect(metrics.completed).toBe(true);
    vi.restoreAllMocks();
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

  it("allows one artisan publication per Algeria day and blocks the second", async () => {
    const firstApproval = await send("/api/v1/admin/reels/" + pendingReelId + "/review", "PATCH", adminToken, { decision: "approve" });
    expect(firstApproval.status).toBe(200);

    const draft = await send("/api/v1/reels/drafts", "POST", artisanToken, { mediaAssetId: draftMediaId, caption: "Second same-day Reel" });
    expect(draft.status).toBe(201);
    const draftId = (await draft.json() as { id: string }).id;
    expect((await send("/api/v1/reels/" + draftId + "/submit", "POST", artisanToken, {})).status).toBe(200);
    const secondApproval = await send("/api/v1/admin/reels/" + draftId + "/review", "PATCH", adminToken, { decision: "approve" });
    expect(secondApproval.status).toBe(409);
    expect(await secondApproval.text()).toContain("one Reel per day");
  });

  it("lets administrators pause, resume and set a distribution end date for published Reels", async () => {
    const listed = await get("/api/v1/admin/reels/manage", adminToken);
    expect(listed.status).toBe(200);
    expect((await listed.json() as { items: Array<{ id: string }> }).items.map(item => item.id)).toContain(publishedReelId);

    const paused = await send(`/api/v1/admin/reels/${publishedReelId}/distribution`, "PATCH", adminToken, {
      state: "paused",
      endsAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
    });
    expect(paused.status).toBe(200);
    const pausedRow = await env.DB.prepare("SELECT distribution_state FROM reels WHERE id=?")
      .bind(publishedReelId).first<{ distribution_state: string }>();
    expect(pausedRow?.distribution_state).toBe("paused");

    const invalid = await send(`/api/v1/admin/reels/${publishedReelId}/distribution`, "PATCH", adminToken, {
      state: "active",
      endsAt: Date.now() - 1000,
    });
    expect(invalid.status).toBe(409);

    const resumed = await send(`/api/v1/admin/reels/${publishedReelId}/distribution`, "PATCH", adminToken, {
      state: "active",
      endsAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
    });
    expect(resumed.status).toBe(200);
    const feedRow = await env.DB.prepare("SELECT distribution_ends_at FROM reels_feed WHERE reel_id=?")
      .bind(publishedReelId).first<{ distribution_ends_at: number | null }>();
    expect(feedRow?.distribution_ends_at).toBeGreaterThan(Date.now());
  });

  it("lets administrators pause and resume published Reel distribution", async () => {
    const listed = await get("/api/v1/admin/reels/manage", adminToken);
    expect(listed.status).toBe(200);
    expect((await listed.json() as { items: Array<{ id: string }> }).items.map(item => item.id)).toContain(publishedReelId);

    const pauseEnd = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const paused = await send(`/api/v1/admin/reels/${publishedReelId}/distribution`, "PATCH", adminToken, {
      state: "paused",
      endsAt: pauseEnd,
    });
    expect(paused.status).toBe(200);
    const pausedRow = await env.DB.prepare("SELECT distribution_state FROM reels WHERE id=?")
      .bind(publishedReelId).first<{ distribution_state: string }>();
    expect(pausedRow?.distribution_state).toBe("paused");

    const invalid = await send(`/api/v1/admin/reels/${publishedReelId}/distribution`, "PATCH", adminToken, {
      state: "active",
      endsAt: Date.now() - 1000,
    });
    expect(invalid.status).toBe(409);

    const prioritized = await send(`/api/v1/admin/reels/${publishedReelId}/priority`, "PATCH", adminToken, { priority: 50 });
    expect(prioritized.status).toBe(200);
    const priorityRow = await env.DB.prepare("SELECT admin_priority FROM reels WHERE id=?")
      .bind(publishedReelId).first<{ admin_priority: number }>();
    expect(priorityRow?.admin_priority).toBe(50);

    const resumedEnd = Date.now() + 30 * 24 * 60 * 60 * 1000;
    const resumed = await send(`/api/v1/admin/reels/${publishedReelId}/distribution`, "PATCH", adminToken, {
      state: "active",
      endsAt: resumedEnd,
    });
    expect(resumed.status).toBe(200);
    const feedRow = await env.DB.prepare("SELECT distribution_ends_at FROM reels_feed WHERE reel_id=?")
      .bind(publishedReelId).first<{ distribution_ends_at: number | null }>();
    expect(feedRow?.distribution_ends_at).toBe(resumedEnd);
  });

  it("checks the daily artisan publication limit before transfer and exempts administrators", async () => {
    const now = Date.now();
    await env.DB.prepare("UPDATE reels SET published_at=? WHERE id=?").bind(now, secondReelId).run();
    const quotaEnv: Env = { ...workerEnv, MEDIA_BUCKET: {} as R2Bucket };
    const artisanQuota = await get("/api/v1/reels/uploads/quota?sizeBytes=1024", artisanToken, quotaEnv);
    expect(artisanQuota.status).toBe(200);
    expect(await artisanQuota.json()).toMatchObject({ allowed: false, reason: "daily_publication_limit", isAdmin: false, artisanReelsPublishedToday: 1 });
    const adminQuota = await get("/api/v1/reels/uploads/quota?sizeBytes=1024", adminToken, quotaEnv);
    expect(adminQuota.status).toBe(200);
    expect(await adminQuota.json()).toMatchObject({ allowed: true, reason: null, isAdmin: true });
  });

  it("uploads MP4 bytes to private R2 and serves them only after Reel publication", async () => {
    const stored = new Map<string, Uint8Array>();
    const bucket = {
      put: vi.fn(async (key: string, value: ReadableStream<Uint8Array>) => {
        stored.set(key, new Uint8Array(await new Response(value).arrayBuffer()));
        return { size: stored.get(key)?.byteLength ?? 0 } as R2Object;
      }),
      delete: vi.fn(async (key: string) => { stored.delete(key); }),
      get: vi.fn(async (key: string) => {
        const bytes = stored.get(key);
        if (!bytes) return null;
        return {
          body: new Response(bytes.buffer as ArrayBuffer).body!,
          size: bytes.byteLength,
          range: undefined,
          httpEtag: '"r2-test-etag"',
          writeHttpMetadata(headers: Headers) { headers.set("Content-Type", "video/mp4"); },
        } as R2ObjectBody;
      }),
      head: vi.fn(async () => null),
    } as unknown as R2Bucket;
    const r2Env: Env = { ...workerEnv, MEDIA_BUCKET: bucket };
    const bytes = Uint8Array.from([0,0,0,16,102,116,121,112,105,115,111,109,0,0,0,0]);
    const oversizedBytes = Uint8Array.from([...bytes, 1]);
    const oversized = await app.request("/api/v1/reels/uploads", {
      method: "POST",
      headers: { ...headers(adminToken), "Content-Type": "video/mp4", "Content-Length": String(bytes.byteLength) },
      body: oversizedBytes.buffer as ArrayBuffer,
    }, r2Env);
    expect(oversized.status).toBe(400);
    expect(bucket.delete).toHaveBeenCalledTimes(1);
    expect(bucket.put).not.toHaveBeenCalled();

    const uploaded = await app.request("/api/v1/reels/uploads", {
      method: "POST",
      headers: { ...headers(adminToken), "Content-Type": "video/mp4", "Content-Length": String(bytes.byteLength) },
      body: bytes.buffer as ArrayBuffer,
    }, r2Env);
    expect(uploaded.status).toBe(201);
    const asset = await uploaded.json() as { mediaAssetId: string; status: string };
    expect(asset.status).toBe("ready");
    expect(bucket.put).toHaveBeenCalledTimes(1);
    const posterBytes = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);
    const posterUpload = await app.request("/api/v1/reels/uploads/" + asset.mediaAssetId + "/poster", {
      method: "PUT", headers: { ...headers(adminToken), "Content-Type": "image/jpeg", "Content-Length": String(posterBytes.byteLength) },
      body: posterBytes.buffer as ArrayBuffer,
    }, r2Env);
    expect(posterUpload.status).toBe(200);

    const hiddenBeforePublish = await get("/api/v1/reels/media/" + asset.mediaAssetId, undefined, r2Env);
    expect(hiddenBeforePublish.status).toBe(404);
    const draft = await send("/api/v1/reels/drafts", "POST", adminToken, { mediaAssetId: asset.mediaAssetId, caption: "R2 test" }, r2Env);
    expect(draft.status).toBe(201);
    const published = await draft.json() as { id: string; state: string };
    const reelId = published.id;
    expect(published.state).toBe("published");
    expect((await send("/api/v1/reels/" + reelId + "/submit", "POST", adminToken, {}, r2Env)).status).toBe(409);
    expect((await send("/api/v1/admin/reels/" + reelId + "/review", "PATCH", adminToken, { decision: "approve" }, r2Env)).status).toBe(404);

    const secondUpload = await app.request("/api/v1/reels/uploads", {
      method: "POST",
      headers: { ...headers(adminToken), "Content-Type": "video/mp4", "Content-Length": String(bytes.byteLength) },
      body: bytes.buffer as ArrayBuffer,
    }, r2Env);
    expect(secondUpload.status).toBe(201);
    const secondAsset = await secondUpload.json() as { mediaAssetId: string; status: string };
    expect(secondAsset.status).toBe("ready");
    const secondDraft = await send("/api/v1/reels/drafts", "POST", adminToken, { mediaAssetId: secondAsset.mediaAssetId, caption: "Second admin Reel" }, r2Env);
    expect(secondDraft.status).toBe(201);
    expect((await secondDraft.json() as { state: string }).state).toBe("published");
    const media = await get("/api/v1/reels/media/" + asset.mediaAssetId, undefined, r2Env);
    expect(media.status).toBe(200);
    expect(media.headers.get("Content-Type")).toBe("video/mp4");
    expect(new Uint8Array(await media.arrayBuffer())).toEqual(bytes);
    const posterResponse = await get("/api/v1/reels/media/" + asset.mediaAssetId + "/poster", undefined, r2Env);
    expect(posterResponse.status).toBe(200);
    expect(posterResponse.headers.get("Content-Type")).toBe("image/jpeg");
    expect(new Uint8Array(await posterResponse.arrayBuffer())).toEqual(posterBytes);
  });

  it("returns a stable storage error and clears the reservation when R2 upload and cleanup fail", async () => {
    const bucket = {
      put: vi.fn(async (_key: string, body: ReadableStream<Uint8Array>) => { await new Response(body).arrayBuffer(); throw new Error("simulated R2 write failure"); }),
      delete: vi.fn(async () => { throw new Error("simulated R2 cleanup failure"); }),
    } as unknown as R2Bucket;
    const r2Env: Env = { ...workerEnv, MEDIA_BUCKET: bucket };
    const bytes = Uint8Array.from([0,0,0,16,102,116,121,112,105,115,111,109,0,0,0,0]);
    const response = await app.request("/api/v1/reels/uploads", {
      method: "POST",
      headers: { ...headers(adminToken), "Content-Type": "video/mp4", "Content-Length": String(bytes.byteLength) },
      body: bytes.buffer as ArrayBuffer,
    }, r2Env);
    expect(response.status).toBe(503);
    expect((await response.json() as { code: string }).code).toBe("SERVICE_UNAVAILABLE");
    expect(bucket.put).toHaveBeenCalledTimes(1);
    expect(bucket.delete).toHaveBeenCalledTimes(1);
    const reservation = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM r2_media_assets WHERE owner_id=? AND status='uploading' AND created_at>=?",
    ).bind(adminId, Date.now() - 60_000).first<{ count: number }>();
    expect(Number(reservation?.count ?? 0)).toBe(0);
  });

  it("keeps R2 uploads fail-closed when the environment has no bucket binding", async () => {
    const upload = await send("/api/v1/reels/uploads", "POST", artisanToken);
    expect(upload.status).toBe(503);
    const ready = await get("/api/v1/reels/uploads/" + publishedMediaId + "/status", artisanToken);
    expect(ready.status).toBe(200);
    expect((await ready.json() as { status: string }).status).toBe("ready");
    const waiting = await get("/api/v1/reels/uploads/" + waitingMediaId + "/status", artisanToken);
    expect((await waiting.json() as { status: string }).status).toBe("uploading");
    expect((await get("/api/v1/reels/uploads/" + ulid() + "/status", artisanToken)).status).toBe(404);
  });
});
