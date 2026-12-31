import { Hono, type Context } from "hono";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, ServiceUnavailableError } from "@amal/errors";
import { emptyInputSchema } from "@amal/schemas";
import { requireUlidParam, validateInput } from "../../http";
import { ulid } from "ulid";
import type { AppEnv } from "../../types";
import { accountsAuth, getAccountById } from "../accounts";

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
  if (!c.env.MEDIA_BUCKET) throw new ServiceUnavailableError("R2 media storage is not configured for this environment");
  return c.env.MEDIA_BUCKET;
}

async function inspectMp4Stream(
  body: ReadableStream<Uint8Array>,
  expectedSize: number,
): Promise<ReadableStream<Uint8Array>> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (length < 12) {
    const part = await reader.read();
    if (part.done) break;
    length += part.value.byteLength;
    if (length > expectedSize || length > MAX_REEL_BYTES) {
      await reader.cancel();
      throw new BadRequestError("Uploaded video exceeds its declared size limit");
    }
    chunks.push(part.value);
  }
  const prefix = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { prefix.set(chunk, offset); offset += chunk.byteLength; }
  if (length < 12 || String.fromCharCode(...prefix.slice(4, 8)) !== "ftyp") {
    await reader.cancel();
    throw new BadRequestError("Only valid MP4 video files are accepted");
  }

  let totalBytes = length;
  let prefixPending = true;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (prefixPending) {
        prefixPending = false;
        controller.enqueue(prefix);
        return;
      }
      try {
        const part = await reader.read();
        if (part.done) {
          if (totalBytes !== expectedSize) {
            controller.error(new BadRequestError("Uploaded byte count does not match Content-Length"));
            return;
          }
          controller.close();
          return;
        }
        totalBytes += part.value.byteLength;
        if (totalBytes > expectedSize || totalBytes > MAX_REEL_BYTES) {
          await reader.cancel();
          controller.error(new BadRequestError("Uploaded video exceeds its declared size limit"));
          return;
        }
        controller.enqueue(part.value);
      } catch (error) {
        controller.error(error);
      }
    },
    cancel(reason) { return reader.cancel(reason); },
  });
}

export function registerR2ReelsRoutes(app: Hono<AppEnv>) {
  const auth = accountsAuth.requireAuth();
  const publisher = accountsAuth.requireRole(["artisan", "admin", "super_admin"]);
  const publish = accountsAuth.requirePermission("reels:publish");
  const admin = accountsAuth.requireRole(["admin", "super_admin"]);
  const moderate = accountsAuth.requirePermission("admin:moderation:manage");

  app.get("/api/v1/admin/reels/:id/media", auth, admin, moderate, validateInput(emptyInputSchema, "none"), async c => {
    await activePublisher(c);
    const id = requireUlidParam(c, "id");
    const row = await c.env.DB.prepare(`
      SELECT m.object_key,m.size_bytes
      FROM reels r JOIN r2_media_assets m ON m.id=r.media_asset_id
      WHERE r.id=? AND r.publication_state='pending_review' AND m.status='ready' AND m.media_type='reel_video'
      LIMIT 1
    `).bind(id).first<{object_key:string;size_bytes:number}>();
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



  app.get("/api/v1/reels/uploads/quota", auth, publisher, publish, async c => {
    requireBucket(c);
    const account = await activePublisher(c);
    const size = Number(c.req.query("sizeBytes"));
    if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_REEL_BYTES) {
      throw new BadRequestError("Video size must be between 1 byte and 50 MiB");
    }
    const maxBucketBytes = c.env.APP_ENV === "production" ? 7 * 1024 * 1024 * 1024 : 1 * 1024 * 1024 * 1024;
    const usage = await c.env.DB.prepare(`
      SELECT COALESCE(SUM(size_bytes),0) AS used_bytes,
        SUM(CASE WHEN owner_id=? AND media_type='reel_video' AND status IN ('uploading','ready') THEN 1 ELSE 0 END) AS owner_assets
      FROM r2_media_assets WHERE status IN ('uploading','ready')
    `).bind(account.user.id).first<{used_bytes:number;owner_assets:number|null}>();
    const usedBytes = Number(usage?.used_bytes ?? 0);
    const ownerAssets = Number(usage?.owner_assets ?? 0);
    const isAdmin = account.roles.some(role => role === "admin" || role === "super_admin");
    const storageAvailable = Math.max(0, maxBucketBytes - usedBytes);
    const storageAllowed = size <= storageAvailable;
    const accountAllowed = isAdmin || ownerAssets < 1;
    return c.json({
      allowed: storageAllowed && accountAllowed,
      reason: !storageAllowed ? "environment_storage" : !accountAllowed ? "account_reel_limit" : null,
      isAdmin,
      activeAccountReels: ownerAssets,
      storageUsedBytes: usedBytes,
      storageLimitBytes: maxBucketBytes,
      storageAvailableBytes: storageAvailable,
      requestedBytes: size,
      maxUploadBytes: MAX_REEL_BYTES,
    });
  });

  app.post("/api/v1/reels/uploads", auth, publisher, publish, validateInput(emptyInputSchema, "none"), async c => {
    const account = await activePublisher(c);
    const bucket = requireBucket(c);
    const origin = c.req.header("Origin");
    const allowedOrigins = new Set((c.env.CORS_ALLOWED_ORIGINS ?? "").split(",").map(value => value.trim()).filter(Boolean));
    if (c.env.APP_ENV === "dev") {
      for (const localOrigin of ["http://localhost:5173", "http://localhost:5174", "http://localhost:5175"]) allowedOrigins.add(localOrigin);
    }
    if (origin && !allowedOrigins.has(origin)) throw new ForbiddenError("Upload origin is not allowed");

    const contentType = (c.req.header("Content-Type") ?? "").split(";")[0].trim().toLowerCase();
    if (contentType !== MP4_CONTENT_TYPE) throw new BadRequestError("Upload must use video/mp4");
    const size = Number(c.req.header("Content-Length"));
    if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_REEL_BYTES) {
      throw new BadRequestError("Video size must be between 1 byte and 50 MiB");
    }
    if (!c.req.raw.body) throw new BadRequestError("Video body is required");

    const id = ulid(), now = Date.now();
    const maxBucketBytes = c.env.APP_ENV === "production" ? 7 * 1024 * 1024 * 1024 : 1 * 1024 * 1024 * 1024;
    const environment = c.env.APP_ENV === "production" ? "production" : c.env.APP_ENV;
    const key = `${environment}/reels/${account.user.id}/${id}.mp4`;
    const reservation = await c.env.DB.prepare(`
      INSERT INTO r2_media_assets(id,owner_id,media_type,object_key,content_type,size_bytes,status,created_at,updated_at)
      SELECT ?,?,'reel_video',?,?,?,'uploading',?,?
      WHERE
        (SELECT COALESCE(SUM(size_bytes),0) FROM r2_media_assets WHERE status IN ('uploading','ready')) + ? <= ?
        AND (?=1 OR (SELECT COUNT(*) FROM r2_media_assets WHERE owner_id=? AND media_type='reel_video' AND status IN ('uploading','ready')) < 1)
    `).bind(id, account.user.id, key, MP4_CONTENT_TYPE, size, now, now, size, maxBucketBytes, account.roles.some(role => role === "admin" || role === "super_admin") ? 1 : 0, account.user.id).run();
    if (reservation.meta.changes !== 1) {
      const usage = await c.env.DB.prepare("SELECT COALESCE(SUM(size_bytes),0) AS used_bytes FROM r2_media_assets WHERE status IN ('uploading','ready')").first<{used_bytes:number}>();
      if (Number(usage?.used_bytes ?? 0) + size > maxBucketBytes) {
        throw new ConflictError("تجاوزت مساحة تخزين البيئة المتاحة. احذف مقاطع غير مستخدمة أو تواصل مع الإدارة.");
      }
      if (!account.roles.some(role => role === "admin" || role === "super_admin")) {
        throw new ConflictError("لديك مقطع نشط واحد بالفعل. احذف المقطع السابق قبل رفع مقطع آخر.");
      }
      throw new ConflictError("تعذر حجز مساحة الفيديو. حاول مرة أخرى.");
    }

    try {
      const inspectedStream = await inspectMp4Stream(c.req.raw.body, size);
      const fixedLength = new FixedLengthStream(size);
      const [pipeResult, putResult] = await Promise.allSettled([
        inspectedStream.pipeTo(fixedLength.writable),
        bucket.put(key, fixedLength.readable, {
          httpMetadata: { contentType: MP4_CONTENT_TYPE, cacheControl: "public, max-age=60, s-maxage=60" },
          customMetadata: { mediaAssetId: id, ownerId: account.user.id, environment },
        }),
      ]);
      if (pipeResult.status === "rejected") throw pipeResult.reason;
      if (putResult.status === "rejected") throw putResult.reason;
      const stored = putResult.value;
      if (!stored || stored.size !== size) throw new BadRequestError("Uploaded byte count does not match the declared file size");
      await c.env.DB.prepare("UPDATE r2_media_assets SET status='ready',size_bytes=?,updated_at=? WHERE id=? AND owner_id=? AND status='uploading'")
        .bind(stored.size, Date.now(), id, account.user.id).run();
      return c.json({ mediaAssetId: id, status: "ready", sizeBytes: size }, 201);
    } catch (error) {
      const errorName = error instanceof Error ? error.name : "UnknownError";
      const errorMessage = error instanceof Error ? error.message.replace(/[\r\n]+/g, " ").slice(0, 200) : "Non-Error rejection";
      console.error("AMAL R2 Reel upload failed", { mediaAssetId: id, errorName, errorMessage });
      await bucket.delete(key).catch(cleanupError => {
        console.error("AMAL failed to remove an incomplete Reel object:", cleanupError instanceof Error ? cleanupError.name : "UnknownError");
      });
      await c.env.DB.prepare("DELETE FROM r2_media_assets WHERE id=? AND owner_id=? AND status='uploading'")
        .bind(id, account.user.id).run();
      if (error instanceof BadRequestError) throw error;
      throw new ServiceUnavailableError("Unable to store the video in R2");
    }
  });

  app.get("/api/v1/reels/uploads/:id/status", auth, publisher, publish, validateInput(emptyInputSchema, "none"), async c => {
    const account = await activePublisher(c), id = requireUlidParam(c, "id");
    const row = await c.env.DB.prepare(
      "SELECT id,status,size_bytes,error_message FROM r2_media_assets WHERE id=? AND owner_id=? AND media_type='reel_video'",
    ).bind(id, account.user.id).first<{id:string;status:string;size_bytes:number;error_message:string|null}>();
    if (!row) throw new NotFoundError("Media upload not found");
    return c.json({ mediaAssetId: row.id, status: row.status, sizeBytes: row.size_bytes, error: row.error_message });
  });

  app.delete("/api/v1/reels/uploads/:id", auth, publisher, publish, validateInput(emptyInputSchema, "none"), async c => {
    const account = await activePublisher(c), id = requireUlidParam(c, "id");
    const row = await c.env.DB.prepare(
      "SELECT object_key,poster_object_key FROM r2_media_assets WHERE id=? AND owner_id=? AND media_type='reel_video' AND status IN ('ready','errored')",
    ).bind(id, account.user.id).first<{object_key:string;poster_object_key:string|null}>();
    if (!row) throw new NotFoundError("Media upload not found");
    const linked = await c.env.DB.prepare(
      "SELECT 1 AS found FROM reels WHERE media_asset_id=? AND publication_state!='deleted' LIMIT 1",
    ).bind(id).first<{found:number}>();
    if (linked) throw new ConflictError("Media is still attached to a Reel");
    const bucket = requireBucket(c);
    await bucket.delete(row.object_key);
    if (row.poster_object_key) await bucket.delete(row.poster_object_key);
    await c.env.DB.prepare("UPDATE r2_media_assets SET status='deleted',updated_at=? WHERE id=? AND owner_id=?")
      .bind(Date.now(), id, account.user.id).run();
    return c.body(null, 204);
  });

  app.put("/api/v1/reels/uploads/:id/poster", auth, publisher, publish, validateInput(emptyInputSchema, "none"), async c => {
    const account = await activePublisher(c), id = requireUlidParam(c, "id");
    const contentType = (c.req.header("Content-Type") ?? "").split(";")[0].trim().toLowerCase();
    const size = Number(c.req.header("Content-Length"));
    if (contentType !== "image/jpeg" || !Number.isSafeInteger(size) || size < 4 || size > 300 * 1024) throw new BadRequestError("Poster must be a JPEG image no larger than 300 KiB");
    const row = await c.env.DB.prepare("SELECT object_key FROM r2_media_assets WHERE id=? AND owner_id=? AND media_type='reel_video' AND status='ready' LIMIT 1").bind(id, account.user.id).first<{object_key:string}>();
    if (!row) throw new NotFoundError("Ready Reel upload not found");
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    if (bytes.byteLength !== size || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) throw new BadRequestError("Poster is not a valid JPEG image");
    const posterKey = row.object_key.replace(/\.mp4$/i, ".jpg");
    if (posterKey === row.object_key) throw new BadRequestError("Invalid media object key");
    const bucket = requireBucket(c);
    await bucket.put(posterKey, bytes, { httpMetadata: { contentType: "image/jpeg", cacheControl: "public, max-age=60, s-maxage=60" }, customMetadata: { mediaAssetId: id, ownerId: account.user.id, mediaRole: "poster" } });
    const updated = await c.env.DB.prepare("UPDATE r2_media_assets SET poster_object_key=?,updated_at=? WHERE id=? AND owner_id=? AND status='ready'").bind(posterKey, Date.now(), id, account.user.id).run();
    if (updated.meta.changes !== 1) { await bucket.delete(posterKey); throw new ConflictError("Reel upload changed while saving its poster"); }
    return c.json({ saved: true }, 200);
  });

  app.get("/api/v1/reels/media/:id/poster", async c => {
    const id = requireUlidParam(c, "id");
    const row = await c.env.DB.prepare("SELECT m.poster_object_key FROM r2_media_assets m JOIN reels r ON r.media_asset_id=m.id WHERE m.id=? AND m.status='ready' AND m.poster_object_key IS NOT NULL AND r.publication_state='published' AND r.distribution_state='active' AND r.is_active=1 AND (r.distribution_ends_at IS NULL OR r.distribution_ends_at>?) LIMIT 1").bind(id, Date.now()).first<{poster_object_key:string}>();
    if (!row) throw new NotFoundError("Poster not found");
    const object = await requireBucket(c).get(row.poster_object_key);
    if (!object || !("body" in object)) throw new NotFoundError("Poster not found");
    const headers = new Headers(); object.writeHttpMetadata(headers); headers.set("Content-Type", "image/jpeg"); headers.set("Cache-Control", "public, max-age=60, s-maxage=60"); headers.set("X-Content-Type-Options", "nosniff");
    return new Response(object.body, { headers });
  });

  app.get("/api/v1/reels/media/:id", async c => {
    const id = requireUlidParam(c, "id");
    const row = await c.env.DB.prepare(`
      SELECT m.object_key,m.content_type,m.size_bytes
      FROM r2_media_assets m
      JOIN reels r ON r.media_asset_id=m.id
      WHERE m.id=? AND m.status='ready' AND r.publication_state='published'
        AND r.distribution_state='active' AND r.is_active=1
        AND (r.distribution_ends_at IS NULL OR r.distribution_ends_at>?)
      LIMIT 1
    `).bind(id, Date.now()).first<{object_key:string;content_type:string;size_bytes:number}>();
    if (!row) throw new NotFoundError("Media not found");
    const bucket = requireBucket(c);
    let object: R2ObjectBody | null;
    try {
      const rangeHeaders = c.req.raw.headers.has("If-Range") ? undefined : c.req.raw.headers;
      object = await bucket.get(row.object_key, { range: rangeHeaders });
    } catch (error) {
      if (error instanceof Error && error.message.endsWith("(10039)")) {
        const head = await bucket.head(row.object_key);
        if (!head) throw new NotFoundError("Media object not found");
        return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${head.size}`, "Accept-Ranges": "bytes" } });
      }
      throw error;
    }
    if (!object || !("body" in object)) throw new NotFoundError("Media object not found");
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("Accept-Ranges", "bytes");
    headers.set("ETag", object.httpEtag);
    headers.set("Cache-Control", "public, max-age=60, s-maxage=60");
    headers.set("X-Content-Type-Options", "nosniff");
    const range = object.range;
    if (range && "offset" in range && typeof range.offset === "number" &&
      typeof range.length === "number" && range.length > 0 && range.length < object.size) {
      const end = range.offset + range.length - 1;
      headers.set("Content-Range", `bytes ${range.offset}-${end}/${object.size}`);
      headers.set("Content-Length", String(range.length));
      return new Response(object.body, { status: 206, headers });
    }
    headers.set("Content-Length", String(object.size));
    return new Response(object.body, { status: 200, headers });
  });
}
