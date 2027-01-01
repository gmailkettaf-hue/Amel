import { Hono, type Context } from "hono";
import { BadRequestError, ForbiddenError, NotFoundError, ServiceUnavailableError } from "@amal/errors";
import { emptyInputSchema } from "@amal/schemas";
import { requireUlidParam, validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth, getAccountById } from "../accounts";
import { getAlgeriaDayStart } from "./services/reels-policy.service";

const MAX_REEL_BYTES = 50 * 1024 * 1024;
const MP4_CONTENT_TYPE = "video/mp4";

async function activePublisher(c: Context<AppEnv>) {
  const account = await getAccountById(c.env.DB, c.get("auth").userId);
  if (!account || account.user.status !== "active") throw new ForbiddenError("Active account required");
  if (!account.roles.some(role => ["artisan", "admin", "super_admin"].includes(role))) {
    throw new ForbiddenError("Reels publishing role required");
  }
  return account;
}

function requireBucket(c: Context<AppEnv>): R2Bucket {
  if (!c.env.MEDIA_BUCKET) throw new ServiceUnavailableError("Media storage is not configured");
  return c.env.MEDIA_BUCKET;
}

export function registerR2ReelManagementRoutes(app: Hono<AppEnv>) {
  const auth = accountsAuth.requireAuth();
  const publisher = accountsAuth.requireRole(["artisan", "admin", "super_admin"]);
  const publish = accountsAuth.requirePermission("reels:publish");
  const admin = accountsAuth.requireRole(["admin", "super_admin"]);
  const moderate = accountsAuth.requirePermission("admin:moderation:manage");

  app.get("/api/v1/admin/reels/:id/media", auth, admin, moderate, validateInput(emptyInputSchema, "none"), async c => {
    await activePublisher(c);
    const id = requireUlidParam(c, "id");
    const row = await c.env.DB.prepare(`
      SELECT m.object_key
      FROM reels r JOIN r2_media_assets m ON m.id=r.media_asset_id
      WHERE r.id=? AND r.publication_state='pending_review' AND m.status='ready' AND m.media_type='reel_video'
      LIMIT 1
    `).bind(id).first<{object_key:string}>();
    if (!row) throw new NotFoundError("Pending Reel media not found");
    const object = await requireBucket(c).get(row.object_key, { range: c.req.raw.headers });
    if (!object || !("body" in object)) throw new NotFoundError("Reel media not found");
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("Content-Type", MP4_CONTENT_TYPE);
    headers.set("Accept-Ranges", "bytes");
    headers.set("Cache-Control", "private, no-store");
    headers.set("X-Content-Type-Options", "nosniff");
    const range = object.range;
    if (range && "offset" in range && typeof range.offset === "number" && typeof range.length === "number" && range.length > 0 && range.length < object.size) {
      headers.set("Content-Range", `bytes ${range.offset}-${range.offset + range.length - 1}/${object.size}`);
      headers.set("Content-Length", String(range.length));
      return new Response(object.body, { status: 206, headers });
    }
    headers.set("Content-Length", String(object.size));
    return new Response(object.body, { headers });
  });

  app.get("/api/v1/reels/uploads/quota", auth, publisher, publish, validateInput(emptyInputSchema, "none"), async c => {
    requireBucket(c);
    const account = await activePublisher(c);
    const size = Number(c.req.query("sizeBytes"));
    if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_REEL_BYTES) {
      throw new BadRequestError("Video size must be between 1 byte and 50 MiB");
    }
    const maxBucketBytes = c.env.APP_ENV === "production" ? 7 * 1024 * 1024 * 1024 : 1 * 1024 * 1024 * 1024;
    const now = Date.now();
    const dayStart = getAlgeriaDayStart(now);
    const usage = await c.env.DB.prepare(`
      SELECT COALESCE(SUM(size_bytes),0) AS used_bytes,
        SUM(CASE WHEN owner_id=? AND media_type='reel_video' AND status IN ('uploading','ready')
          AND NOT EXISTS (
            SELECT 1 FROM reels pending
            WHERE pending.media_asset_id=r2_media_assets.id
              AND pending.publication_state IN ('draft','processing','pending_review','rejected')
          ) THEN 1 ELSE 0 END) AS pending_assets,
        (SELECT COUNT(*) FROM reels published
          WHERE published.publisher_type='artisan' AND published.publisher_id=?
            AND published.published_at>=? AND published.published_at<=?) AS published_today
      FROM r2_media_assets WHERE status IN ('uploading','ready')
    `).bind(account.user.id, account.user.id, dayStart, now).first<{used_bytes:number;pending_assets:number|null;published_today:number}>();
    const usedBytes = Number(usage?.used_bytes ?? 0);
    const pendingAssets = Number(usage?.pending_assets ?? 0);
    const publishedToday = Number(usage?.published_today ?? 0);
    const isAdmin = account.roles.some(role => role === "admin" || role === "super_admin");
    const storageAvailable = Math.max(0, maxBucketBytes - usedBytes);
    const storageAllowed = size <= storageAvailable;
    const pendingAllowed = isAdmin || pendingAssets < 1;
    const dailyAllowed = isAdmin || publishedToday < 1;
    return c.json({
      allowed: storageAllowed && pendingAllowed && dailyAllowed,
      reason: !storageAllowed ? "environment_storage" : !dailyAllowed ? "daily_publication_limit" : !pendingAllowed ? "pending_upload_limit" : null,
      isAdmin,
      pendingAccountAssets: pendingAssets,
      artisanReelsPublishedToday: publishedToday,
      storageUsedBytes: usedBytes,
      storageLimitBytes: maxBucketBytes,
      storageAvailableBytes: storageAvailable,
      requestedBytes: size,
      maxUploadBytes: MAX_REEL_BYTES,
    });
  });
}
