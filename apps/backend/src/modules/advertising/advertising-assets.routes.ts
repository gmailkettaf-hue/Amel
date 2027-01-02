import { Hono, type Context } from "hono";
import { ulid } from "ulid";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, ServiceUnavailableError } from "@amal/errors";
import { emptyInputSchema } from "@amal/schemas";
import { validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth, getAccountById } from "../accounts";

const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
const PRODUCTION_AD_QUOTA = 100 * 1024 * 1024;
const OTHER_ENV_AD_QUOTA = 50 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "video/mp4"]);

function requireBucket(c: Context<AppEnv>): R2Bucket {
  if (!c.env.MEDIA_BUCKET) throw new ServiceUnavailableError("Advertising media storage is not configured");
  return c.env.MEDIA_BUCKET;
}

async function activeAccount(c: Context<AppEnv>) {
  const account = await getAccountById(c.env.DB, c.get("auth").userId);
  if (!account || account.user.status !== "active") throw new ForbiddenError("Active account required");
  return account;
}

function validSignature(bytes: Uint8Array, type: string): boolean {
  if (type === "image/jpeg") return bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9;
  if (type === "image/png") return bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((v,i) => bytes[i] === v);
  if (type === "image/webp") return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0,4)) === "RIFF" && String.fromCharCode(...bytes.slice(8,12)) === "WEBP";
  if (type === "video/mp4") return bytes.length >= 12 && String.fromCharCode(...bytes.slice(4,8)) === "ftyp";
  return false;
}

function responseHeaders(type: string, cache: string): Headers {
  const headers = new Headers();
  headers.set("Content-Type", type);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Cache-Control", cache);
  return headers;
}

export function registerAdvertisingAssetRoutes(app: Hono<AppEnv>, base: string): void {
  const auth = accountsAuth.requireAuth();
  const advertiser = accountsAuth.requireRole(["customer", "artisan"]);
  const previewRoles = accountsAuth.requireRole(["customer", "artisan", "admin", "super_admin"]);
  const manage = accountsAuth.requirePermission("advertising:request:manage");
  const preview = accountsAuth.requirePermission("advertising:media:preview");

  app.post(base + "/uploads", auth, advertiser, manage, validateInput(emptyInputSchema, "none"), async c => {
    const account = await activeAccount(c);
    const bucket = requireBucket(c);
    const origin = c.req.header("Origin");
    const allowed = new Set((c.env.CORS_ALLOWED_ORIGINS ?? "").split(",").map(value => value.trim()).filter(Boolean));
    if (c.env.APP_ENV === "dev") for (const value of ["http://localhost:5173","http://localhost:5174","http://localhost:5175"]) allowed.add(value);
    if (origin && !allowed.has(origin)) throw new ForbiddenError("Upload origin is not allowed");

    const contentType = (c.req.header("Content-Type") ?? "").split(";")[0].trim().toLowerCase();
    const size = Number(c.req.header("Content-Length"));
    const maxBytes = contentType === "video/mp4" ? VIDEO_MAX_BYTES : IMAGE_MAX_BYTES;
    if (!ALLOWED_TYPES.has(contentType) || !Number.isSafeInteger(size) || size <= 0 || size > maxBytes) {
      throw new BadRequestError("اختر صورة حتى 10 MiB أو فيديو MP4 حتى 50 MiB.");
    }
    if (!c.req.raw.body) throw new BadRequestError("ملف الإعلان مطلوب.");

    const id = ulid();
    const now = Date.now();
    const envPrefix = c.env.APP_ENV === "production" ? "production" : c.env.APP_ENV;
    const extension = contentType === "image/jpeg" ? "jpg" : contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "mp4";
    const mediaType = contentType === "video/mp4" ? "video" : "image";
    const key = `${envPrefix}/advertising/${account.user.id}/${id}.${extension}`;
    const quota = c.env.APP_ENV === "production" ? PRODUCTION_AD_QUOTA : OTHER_ENV_AD_QUOTA;
    const reserved = await c.env.DB.prepare(`
      INSERT INTO advertising_media_assets(id,owner_id,object_key,media_type,content_type,size_bytes,status,created_at,updated_at)
      SELECT ?,?,?,?,?,?,'uploading',?,?
      WHERE (SELECT COALESCE(SUM(size_bytes),0) FROM advertising_media_assets WHERE status IN ('uploading','ready')) + ? <= ?
    `).bind(id, account.user.id, key, mediaType, contentType, size, now, now, size, quota).run();
    if (reserved.meta.changes !== 1) throw new ConflictError("وصلت مساحة الإعلانات إلى حد التخزين المسموح لهذه البيئة.");

    try {
      const bytes = new Uint8Array(await c.req.arrayBuffer());
      if (bytes.byteLength !== size || !validSignature(bytes, contentType)) throw new BadRequestError("محتوى الملف لا يطابق نوعه المعلن.");
      const object = await bucket.put(key, bytes, {
        httpMetadata: { contentType, cacheControl: "public, max-age=60, s-maxage=60" },
        customMetadata: { mediaAssetId: id, ownerId: account.user.id, environment: envPrefix, purpose: "advertising" },
      });
      if (!object || object.size !== size) throw new ServiceUnavailableError("تعذر التحقق من الملف المخزن.");
      const updated = await c.env.DB.prepare("UPDATE advertising_media_assets SET status='ready',updated_at=? WHERE id=? AND owner_id=? AND status='uploading'")
        .bind(Date.now(), id, account.user.id).run();
      if (updated.meta.changes !== 1) throw new ConflictError("تغير سجل الملف أثناء الرفع.");
      return c.json({ assetId: id, mediaType, contentType, sizeBytes: size, status: "ready" }, 201);
    } catch (error) {
      try { await bucket.delete(key); } catch { /* best-effort cleanup */ }
      await c.env.DB.prepare("DELETE FROM advertising_media_assets WHERE id=? AND owner_id=? AND status='uploading'").bind(id, account.user.id).run();
      if (error instanceof BadRequestError || error instanceof ConflictError) throw error;
      throw new ServiceUnavailableError("فشل حفظ المادة الإعلانية في التخزين.");
    }
  });

  app.delete(base + "/uploads/:id", auth, advertiser, manage, validateInput(emptyInputSchema, "none"), async c => {
    const account = await activeAccount(c);
    const id = c.req.param("id");
    const row = await c.env.DB.prepare("SELECT object_key FROM advertising_media_assets WHERE id=? AND owner_id=? AND status='ready'").bind(id, account.user.id).first<{object_key:string}>();
    if (!row) throw new NotFoundError("Advertising upload not found");
    const linked = await c.env.DB.prepare("SELECT 1 AS found FROM advertising_creatives WHERE asset_id=? LIMIT 1").bind(id).first();
    if (linked) throw new ConflictError("لا يمكن حذف ملف مرتبط بمادة إعلانية.");
    await requireBucket(c).delete(row.object_key);
    await c.env.DB.prepare("UPDATE advertising_media_assets SET status='deleted',updated_at=? WHERE id=? AND owner_id=?").bind(Date.now(), id, account.user.id).run();
    return c.body(null, 204);
  });

  app.get(base + "/uploads/:id/preview", auth, previewRoles, preview, validateInput(emptyInputSchema, "none"), async c => {
    const account = await activeAccount(c);
    const id = c.req.param("id");
    const row = await c.env.DB.prepare("SELECT owner_id,object_key,content_type FROM advertising_media_assets WHERE id=? AND status='ready'").bind(id).first<{owner_id:string;object_key:string;content_type:string}>();
    if (!row) throw new NotFoundError("Advertising media not found");
    const isAdmin = account.roles.some(role => role === "admin" || role === "super_admin");
    if (row.owner_id !== account.user.id && !isAdmin) throw new ForbiddenError("Media owner or administrator required");
    const object = await requireBucket(c).get(row.object_key);
    if (!object || !("body" in object)) throw new NotFoundError("Advertising media object not found");
    const headers = responseHeaders(row.content_type, "private, no-store");
    object.writeHttpMetadata(headers);
    headers.set("Content-Type", row.content_type);
    headers.set("Cache-Control", "private, no-store");
    headers.set("X-Content-Type-Options", "nosniff");
    return new Response(object.body, { headers });
  });

  app.get(base + "/media/:id", async c => {
    const id = c.req.param("id");
    const row = await c.env.DB.prepare(`
      SELECT a.object_key,a.content_type FROM advertising_media_assets a
      JOIN advertising_creatives x ON x.asset_id=a.id
      JOIN advertising_campaigns p ON p.id=x.campaign_id
      WHERE a.id=? AND a.status='ready' AND x.status='approved'
        AND p.status='approved' AND p.activated_at IS NOT NULL
        AND p.starts_at<=? AND p.ends_at>?
      LIMIT 1
    `).bind(id, Date.now(), Date.now()).first<{object_key:string;content_type:string}>();
    if (!row) throw new NotFoundError("Advertising media not found");
    const object = await requireBucket(c).get(row.object_key);
    if (!object || !("body" in object)) throw new NotFoundError("Advertising media object not found");
    const headers = responseHeaders(row.content_type, "public, max-age=60, s-maxage=60");
    object.writeHttpMetadata(headers);
    headers.set("Content-Type", row.content_type);
    headers.set("Cache-Control", "public, max-age=60, s-maxage=60");
    headers.set("X-Content-Type-Options", "nosniff");
    return new Response(object.body, { headers });
  });
}
