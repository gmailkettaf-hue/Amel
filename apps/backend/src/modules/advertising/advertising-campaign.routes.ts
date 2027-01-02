import { Hono } from "hono";
import { ulid } from "ulid";
import { BadRequestError, ConflictError } from "@amal/errors";
import { emptyInputSchema } from "@amal/schemas";
import { validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth } from "../accounts";
import { AdvertisingService } from "./services/advertising.service";
import { activeUser, idParam, ownedCampaign } from "./advertising.helpers";
import { advertisingCampaignInputSchema, advertisingCreativeInputSchema, type CampaignInput, type CreativeInput } from "./advertising.schemas";

export function registerAdvertisingCampaignRoutes(app: Hono<AppEnv>, base: string): void {
  const auth = accountsAuth.requireAuth();
  const requester = accountsAuth.requireRole(["customer", "artisan"]);
  const submitRequests = accountsAuth.requirePermission("advertising:request:manage");
  app.post(base + "/campaigns", auth, requester, submitRequests, validateInput(advertisingCampaignInputSchema), async c => {
      await activeUser(c);
      const v = c.get("validatedInput") as CampaignInput, now = Date.now(), id = ulid();
      await c.env.DB.prepare("INSERT INTO advertising_campaigns(id,owner_id,name,objective,budget_minor,starts_at,ends_at,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'draft',?,?)")
        .bind(id, c.get("auth").userId, v.name, v.objective, v.budgetMinor, v.startsAt, v.endsAt, now, now).run();
      return c.json({ id, status: "draft" }, 201);
    });
    app.get(base + "/campaigns/me", auth, requester, submitRequests, validateInput(emptyInputSchema, "none"), async c => {
      await activeUser(c);
      const result = await c.env.DB.prepare("SELECT id,name,objective,budget_minor,starts_at,ends_at,status,review_note,created_at,updated_at FROM advertising_campaigns WHERE owner_id=? ORDER BY created_at DESC LIMIT 100")
        .bind(c.get("auth").userId).all();
      return c.json({ campaigns: result.results });
    });
    app.post(base + "/campaigns/:id/creatives", auth, requester, submitRequests, validateInput(advertisingCreativeInputSchema), async c => {
      await activeUser(c);
      const campaignId = idParam(c), campaign = await ownedCampaign(c, campaignId);
      if (campaign.status !== "draft" && campaign.status !== "rejected") throw new ConflictError("Creatives can only be changed while the campaign is a draft or rejected");
      const v = c.get("validatedInput") as CreativeInput;
      const asset = await c.env.DB.prepare("SELECT id FROM advertising_media_assets WHERE id=? AND owner_id=? AND status='ready'")
        .bind(v.assetId, c.get("auth").userId).first<{ id: string }>();
      if (!asset) throw new BadRequestError("يجب رفع ملف إعلاني صالح إلى حسابك قبل إضافته للحملة.");
      const id = ulid(), now = Date.now();
      const inserted = await c.env.DB.prepare("INSERT INTO advertising_creatives(id,campaign_id,owner_id,title,asset_id,destination_url,status,created_at,updated_at) SELECT ?,?,?,?,?,?,'draft',?,? WHERE EXISTS (SELECT 1 FROM advertising_campaigns WHERE id=? AND owner_id=? AND status IN ('draft','rejected'))")
        .bind(id, campaignId, c.get("auth").userId, v.title, v.assetId, v.destinationUrl, now, now, campaignId, c.get("auth").userId).run();
      if (inserted.meta.changes !== 1) throw new ConflictError("Campaign changed while the creative was being added; reload and try again");
      return c.json({ id, status: "draft" }, 201);
    });
    app.get(base + "/campaigns/:id/creatives", auth, requester, submitRequests, validateInput(emptyInputSchema, "none"), async c => {
      await activeUser(c); const campaignId = idParam(c); await ownedCampaign(c, campaignId);
      const result = await c.env.DB.prepare("SELECT x.id,x.title,x.asset_id,x.destination_url,x.status,x.review_note,x.created_at,a.media_type FROM advertising_creatives x LEFT JOIN advertising_media_assets a ON a.id=x.asset_id AND a.status='ready' WHERE x.campaign_id=? ORDER BY x.created_at DESC").bind(campaignId).all();
      return c.json({ creatives: result.results });
    });
    app.post(base + "/campaigns/:id/submit", auth, requester, submitRequests, validateInput(emptyInputSchema, "none"), async c => {
      await activeUser(c); const campaignId = idParam(c), campaign = await ownedCampaign(c, campaignId);
      if (campaign.status !== "draft" && campaign.status !== "rejected") throw new ConflictError("Campaign is not eligible for review");
      const count = await c.env.DB.prepare("SELECT COUNT(*) AS total FROM advertising_creatives WHERE campaign_id=?").bind(campaignId).first<{total:number}>();
      if (!count || count.total < 1) throw new BadRequestError("At least one creative is required");
      const now = Date.now();
      const submitted = await new AdvertisingService(c.env.DB).submitCampaign(campaignId, c.get("auth").userId, now);
      if (!submitted) throw new ConflictError("Campaign or creatives changed concurrently; reload and try again");
      return c.json({ id: campaignId, status: "pending_review" });
    });
  app.get(base + "/campaigns/:id/report", auth, requester, submitRequests, validateInput(emptyInputSchema, "none"), async c => {
    await activeUser(c); const id = idParam(c); await ownedCampaign(c,id);
    const rows = await c.env.DB.prepare("SELECT event_type,surface,COUNT(*) AS total FROM advertising_events WHERE campaign_id=? GROUP BY event_type,surface").bind(id).all();
    return c.json({ campaignId:id, events:rows.results });
  });
}
