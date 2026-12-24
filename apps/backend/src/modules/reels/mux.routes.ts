import { Hono, type Context } from "hono";
import { ForbiddenError, NotFoundError, ServiceUnavailableError } from "@amal/errors";
import { emptyInputSchema } from "@amal/schemas";
import { requireUlidParam, validateInput } from "../../http";
import { ulid } from "ulid";
import type { AppEnv } from "../../types";
import { accountsAuth, getAccountById } from "../accounts";
import { MuxVideoService } from "./services/mux-video.service";

async function activePublisher(c: Context<AppEnv>) {
  const account = await getAccountById(c.env.DB, c.get("auth").userId);
  if (!account || account.user.status !== "active") throw new ForbiddenError("Active account required");
  if (!account.roles.some(role => ["artisan", "admin", "super_admin"].includes(role))) {
    throw new ForbiddenError("Reels publishing role required");
  }
  return account;
}

function assertMuxUploadsEnabled(c: Context<AppEnv>): void {
  if (c.env.MUX_UPLOADS_ENABLED !== "true") {
    throw new ServiceUnavailableError("Reels media uploads are disabled pending an approved media-lifecycle decision");
  }
}

export function registerMuxReelsRoutes(app: Hono<AppEnv>) {
  const auth = accountsAuth.requireAuth();
  const publisher = accountsAuth.requireRole(["artisan", "admin", "super_admin"]);
  const publish = accountsAuth.requirePermission("reels:publish");

  app.post("/api/v1/reels/uploads", auth, publisher, publish, validateInput(emptyInputSchema, "none"), async c => {
    assertMuxUploadsEnabled(c);
    const account = await activePublisher(c);
    if (!c.env.MUX_TOKEN_ID || !c.env.MUX_TOKEN_SECRET) {
      throw new ServiceUnavailableError("Mux Video is not configured");
    }
    const id = ulid(), now = Date.now();
    try {
      const origin = c.req.header("Origin");
      const allowedOrigins = new Set((c.env.CORS_ALLOWED_ORIGINS ?? "").split(",").map(value => value.trim()).filter(Boolean));
      if (c.env.APP_ENV === "dev") {
        for (const localOrigin of ["http://localhost:5173", "http://localhost:5174", "http://localhost:5175"]) allowedOrigins.add(localOrigin);
      }
      if (origin && !allowedOrigins.has(origin)) throw new ForbiddenError("Upload origin is not allowed");
      const upload = await new MuxVideoService(c.env).createDirectUpload(id, account.user.id, origin ?? "https://amal-reels.pages.dev");
      await c.env.DB.prepare(
        "INSERT INTO media_assets(id,owner_id,provider,provider_upload_id,status,created_at,updated_at) VALUES(?,?,'mux',?,'waiting',?,?)",
      ).bind(id, account.user.id, upload.id, now, now).run();
      return c.json({ mediaAssetId: id, uploadId: upload.id, uploadUrl: upload.url, status: "waiting" }, 201);
    } catch (error) {
      if (error instanceof ServiceUnavailableError || error instanceof ForbiddenError) throw error;
      throw new ServiceUnavailableError("Unable to create a Mux upload. Check the Mux Video token permissions and try again.");
    }
  });

  app.get("/api/v1/reels/uploads/:id/status", auth, publisher, publish, validateInput(emptyInputSchema, "none"), async c => {
    assertMuxUploadsEnabled(c);
    const account = await activePublisher(c), id = requireUlidParam(c, "id");
    const row = await c.env.DB.prepare(
      "SELECT id,provider_upload_id,status,provider_asset_id,playback_id,error_message FROM media_assets WHERE id=? AND owner_id=?",
    ).bind(id, account.user.id).first<{id:string;provider_upload_id:string;status:string;provider_asset_id:string|null;playback_id:string|null;error_message:string|null}>();
    if (!row) throw new NotFoundError("Media upload not found");
    if (row.status === "ready" || row.status === "errored" || row.status === "cancelled" || row.status === "timed_out") {
      return c.json({ mediaAssetId: row.id, status: row.status, playbackId: row.playback_id, error: row.error_message });
    }
    if (!c.env.MUX_TOKEN_ID || !c.env.MUX_TOKEN_SECRET) throw new ServiceUnavailableError("Mux Video is not configured");

    try {
      const mux = new MuxVideoService(c.env);
      const upload = (await mux.getUpload(row.provider_upload_id)).data;
      let status = upload.status === "errored" || upload.status === "cancelled" || upload.status === "timed_out" ? upload.status : "waiting";
      const assetId = upload.asset_id ?? row.provider_asset_id;
      let playbackId: string | null = row.playback_id;
      let errorMessage: string | null = null;
      if (upload.status === "asset_created" && assetId) {
        const asset = (await mux.getAsset(assetId)).data;
        status = asset.status === "ready" ? "ready" : asset.status === "errored" ? "errored" : "processing";
        playbackId = asset.playback_ids?.find(item => item.policy === "public")?.id ?? null;
        errorMessage = asset.errors?.messages?.join("; ").slice(0, 500) ?? null;
      }
      await c.env.DB.prepare(
        "UPDATE media_assets SET provider_asset_id=?,playback_id=?,status=?,error_message=?,updated_at=? WHERE id=? AND owner_id=?",
      ).bind(assetId ?? null, playbackId, status, errorMessage, Date.now(), id, account.user.id).run();
      return c.json({
        mediaAssetId: id,
        status,
        playbackId,
        playbackUrl: status === "ready" && playbackId ? `https://stream.mux.com/${playbackId}.m3u8` : null,
        error: errorMessage,
      });
    } catch {
      throw new ServiceUnavailableError("Unable to check Mux upload status right now");
    }
  });
}
