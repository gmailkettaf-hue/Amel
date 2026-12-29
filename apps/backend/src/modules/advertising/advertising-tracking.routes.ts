import { Hono } from "hono";
import { ForbiddenError, NotFoundError, ServiceUnavailableError } from "@amal/errors";
import { validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { AdvertisingService } from "./services/advertising.service";
import { createAdvertisingTrackingToken, verifyAdvertisingTrackingToken } from "./services/advertising-tracking-token.service";
import { advertisingEventInputSchema, advertisingInventoryQuerySchema } from "./advertising.schemas";
import { z } from "zod";

export function registerAdvertisingTrackingRoutes(app: Hono<AppEnv>, base: string): void {
  app.get(base + "/inventory", validateInput(advertisingInventoryQuerySchema, "query"), async c => {
      const { surface } = c.get("validatedInput") as z.infer<typeof advertisingInventoryQuerySchema>;
      const secret = c.env.JWT_SECRET;
      if (!secret || secret.length < 32) throw new ServiceUnavailableError("Advertising tracking is not configured");
      const now = Date.now();
      const rows = await c.env.DB.prepare("SELECT c.id AS campaign_id,x.id AS creative_id,x.title,x.asset_id,x.destination_url FROM advertising_campaigns c JOIN advertising_creatives x ON x.campaign_id=c.id WHERE c.status='approved' AND c.activated_at IS NOT NULL AND x.status='approved' AND c.starts_at<=? AND c.ends_at>? AND ?='core' ORDER BY c.created_at DESC LIMIT 20")
        .bind(now, now, surface).all();
      const items = await Promise.all((rows.results as Array<{ campaign_id: string; creative_id: string; title: string; asset_id: string; destination_url: string }>).map(async row => ({
        ...row,
        impressionToken: await createAdvertisingTrackingToken(secret, { creativeId: row.creative_id, event: "impression", surface }, now),
        clickToken: await createAdvertisingTrackingToken(secret, { creativeId: row.creative_id, event: "click", surface }, now),
      })));
      return c.json({ items, generatedAt: now, contractVersion: 2 });
    });
    app.post(base + "/events", validateInput(advertisingEventInputSchema), async c => {
      const secret = c.env.JWT_SECRET;
      if (!secret || secret.length < 32) throw new ServiceUnavailableError("Advertising tracking is not configured");
      const v = c.get("validatedInput") as z.infer<typeof advertisingEventInputSchema>, now = Date.now();
      const payload = await verifyAdvertisingTrackingToken(secret, v.trackingToken, now);
      if (!payload) throw new ForbiddenError("Advertising tracking token is invalid or expired");
      if (payload.surface !== "core") throw new ForbiddenError("Advertising is delivered only on the Core homepage");
      const eligible = await c.env.DB.prepare("SELECT c.id FROM advertising_campaigns c JOIN advertising_creatives x ON x.campaign_id=c.id WHERE x.id=? AND c.status='approved' AND c.activated_at IS NOT NULL AND x.status='approved' AND c.starts_at<=? AND c.ends_at>?")
        .bind(payload.creativeId, now, now).first<{id:string}>();
      if (!eligible) throw new NotFoundError("Active approved creative not found");
      const ipAddress = c.req.header("CF-Connecting-IP") ?? "unknown";
      const result = await new AdvertisingService(c.env.DB).recordEvent({
        campaignId: eligible.id,
        creativeId: payload.creativeId,
        event: payload.event,
        surface: payload.surface,
        nonce: payload.nonce,
        ipAddress,
        now,
      });
      if (result.rateLimited) return c.json({ recorded: false, reason: "rate_limited" }, 429);
      return c.json({ recorded: result.recorded, duplicate: !result.recorded }, result.recorded ? 201 : 200);
    });
}
