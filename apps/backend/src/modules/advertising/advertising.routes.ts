import { Hono, type Context } from "hono";
import { ulid } from "ulid";
import { z } from "zod";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, ServiceUnavailableError } from "@amal/errors";
import { emptyInputSchema } from "@amal/schemas";
import { requireUlidParam, validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth, getAccountById } from "../accounts";
import { AdvertisingService } from "./services/advertising.service";
import { createAdvertisingTrackingToken, verifyAdvertisingTrackingToken } from "./services/advertising-tracking-token.service";

export const advertisingCampaignInputSchema = z.object({
  name: z.string().trim().min(3).max(120),
  objective: z.enum(["awareness", "traffic", "leads"]),
  budgetMinor: z.number().int().min(0).max(2_000_000_000),
  startsAt: z.number().int().positive(),
  endsAt: z.number().int().positive(),
}).strict().refine(v => v.endsAt > v.startsAt, { path: ["endsAt"], message: "invalid_range" });
export const advertisingCreativeInputSchema = z.object({
  title: z.string().trim().min(2).max(120),
  assetId: z.string().trim().min(1).max(160),
  destinationUrl: z.string().url().max(2048).refine(value => value.startsWith("https://"), "https_required"),
}).strict();
export const advertisingReviewInputSchema = z.object({ decision: z.enum(["approve", "reject"]), note: z.string().trim().max(1000).optional() }).strict();
export const advertisingAdminCreateInputSchema = z.object({ name: z.string().trim().min(3).max(120), objective: z.enum(["awareness", "traffic", "leads"]), budgetMinor: z.number().int().min(0).max(2_000_000_000), startsAt: z.number().int().positive(), endsAt: z.number().int().positive(), title: z.string().trim().min(2).max(120), assetId: z.string().trim().min(1).max(160), destinationUrl: z.string().url().max(2048).refine(value => value.startsWith("https://"), "https_required") }).strict().refine(v => v.endsAt > v.startsAt, { path: ["endsAt"], message: "invalid_range" });
export const advertisingScheduleInputSchema = z.object({ startsAt: z.number().int().positive(), endsAt: z.number().int().positive() }).strict().refine(v => v.endsAt > v.startsAt, { path: ["endsAt"], message: "invalid_range" });
export const advertisingEventInputSchema = z.object({ trackingToken: z.string().min(40).max(2048) }).strict();
export const advertisingInventoryQuerySchema = z.object({ surface: z.enum(["core", "reels"]).default("core") }).strict();
type CampaignInput = z.infer<typeof advertisingCampaignInputSchema>;
type CreativeInput = z.infer<typeof advertisingCreativeInputSchema>;

function idParam(c: Context<AppEnv>, key = "id"): string {
  return requireUlidParam(c, key);
}
async function activeUser(c: Context<AppEnv>) {
  const account = await getAccountById(c.env.DB, c.get("auth").userId);
  if (!account || account.user.status !== "active") throw new ForbiddenError("Active account required");
  return account;
}
async function ownedCampaign(c: Context<AppEnv>, id: string) {
  const row = await c.env.DB.prepare("SELECT * FROM advertising_campaigns WHERE id=?").bind(id).first<Record<string, unknown>>();
  if (!row) throw new NotFoundError("Campaign not found");
  if (row.owner_id !== c.get("auth").userId) throw new ForbiddenError("Campaign owner required");
  return row;
}
export function registerAdvertisingRoutes(app: Hono<AppEnv>): void {
  const base = "/api/v1/advertising";
  const auth = accountsAuth.requireAuth();
  const requester = accountsAuth.requireRole(["customer", "artisan"]);
  const submitRequests = accountsAuth.requirePermission("advertising:request:manage");
  const admin = accountsAuth.requireRole(["admin", "super_admin"]);
  const manageCampaigns = accountsAuth.requirePermission("advertising:campaign:manage");
  const moderate = accountsAuth.requirePermission("admin:moderation:manage");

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
    const v = c.get("validatedInput") as CreativeInput, id = ulid(), now = Date.now();
    await c.env.DB.prepare("INSERT INTO advertising_creatives(id,campaign_id,owner_id,title,asset_id,destination_url,status,created_at,updated_at) VALUES(?,?,?,?,?,?,'draft',?,?)")
      .bind(id, campaignId, c.get("auth").userId, v.title, v.assetId, v.destinationUrl, now, now).run();
    return c.json({ id, status: "draft" }, 201);
  });
  app.get(base + "/campaigns/:id/creatives", auth, requester, submitRequests, validateInput(emptyInputSchema, "none"), async c => {
    await activeUser(c); const campaignId = idParam(c); await ownedCampaign(c, campaignId);
    const result = await c.env.DB.prepare("SELECT id,title,asset_id,destination_url,status,review_note,created_at FROM advertising_creatives WHERE campaign_id=? ORDER BY created_at DESC").bind(campaignId).all();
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
  app.get(base + "/admin/pending", auth, admin, moderate, validateInput(emptyInputSchema, "none"), async c => {
    const rows = await c.env.DB.prepare("SELECT c.id,c.owner_id,c.name,c.objective,c.budget_minor,c.starts_at,c.ends_at,c.created_at,(SELECT COUNT(*) FROM advertising_creatives x WHERE x.campaign_id=c.id) AS creative_count FROM advertising_campaigns c WHERE c.status='pending_review' ORDER BY c.created_at ASC LIMIT 100").all<{
      id:string;owner_id:string;name:string;objective:string;budget_minor:number;starts_at:number;ends_at:number;created_at:number;creative_count:number;
    }>();
    const ids = rows.results.map(row => row.id);
    if (!ids.length) return c.json({ campaigns: [] });
    const placeholders = ids.map(() => "?").join(",");
    const creativeRows = await c.env.DB.prepare(
      `SELECT id,campaign_id,title,asset_id,destination_url,status,review_note,created_at FROM advertising_creatives WHERE campaign_id IN (${placeholders}) ORDER BY created_at ASC`,
    ).bind(...ids).all<{
      id:string;campaign_id:string;title:string;asset_id:string;destination_url:string;status:string;review_note:string|null;created_at:number;
    }>();
    const creativesByCampaign = new Map<string, typeof creativeRows.results>();
    for (const creative of creativeRows.results) {
      const list = creativesByCampaign.get(creative.campaign_id) ?? [];
      list.push(creative);
      creativesByCampaign.set(creative.campaign_id, list);
    }
    return c.json({
      campaigns: rows.results.map(campaign => ({
        ...campaign,
        creatives: creativesByCampaign.get(campaign.id) ?? [],
      })),
    });
  });
  app.patch(base + "/admin/campaigns/:id/review", auth, admin, moderate, validateInput(advertisingReviewInputSchema), async c => {
    const id = idParam(c), v = c.get("validatedInput") as z.infer<typeof advertisingReviewInputSchema>, now = Date.now(), adminId = c.get("auth").userId;
    const current = await c.env.DB.prepare("SELECT status FROM advertising_campaigns WHERE id=?").bind(id).first<{status:string}>();
    if (!current) throw new NotFoundError("Campaign not found");
    if (current.status !== "pending_review") throw new ConflictError("Campaign is not pending review");
    const status = v.decision === "approve" ? "approved" : "rejected";
    const reviewed = await new AdvertisingService(c.env.DB).reviewCampaign(id, adminId, status, v.note ?? null, now);
    if (!reviewed) throw new ConflictError("Campaign or creatives changed concurrently; reload and try again");
    return c.json({ id, status });
  });
  app.get(base + "/admin/campaigns", auth, admin, manageCampaigns, validateInput(emptyInputSchema, "none"), async c => {
    const rows = await c.env.DB.prepare("SELECT id,owner_id,name,objective,budget_minor,starts_at,ends_at,status,activated_at,review_note,created_at FROM advertising_campaigns ORDER BY created_at DESC LIMIT 200").all<Record<string, unknown>>();
    const ids = rows.results.map(row => String(row.id));
    if (!ids.length) return c.json({ campaigns: [] });
    const placeholders = ids.map(() => "?").join(",");
    const creativeRows = await c.env.DB.prepare("SELECT id,campaign_id,title,asset_id,destination_url,status,review_note,created_at FROM advertising_creatives WHERE campaign_id IN (" + placeholders + ") ORDER BY created_at ASC").bind(...ids).all<Record<string, unknown>>();
    const grouped = new Map<string, Record<string, unknown>[]>();
    for (const creative of creativeRows.results) {
      const key = String(creative.campaign_id);
      const list = grouped.get(key) ?? [];
      list.push(creative);
      grouped.set(key, list);
    }
    return c.json({ campaigns: rows.results.map(row => ({ ...row, creatives: grouped.get(String(row.id)) ?? [] })) });
  });
  app.post(base + "/admin/campaigns", auth, admin, manageCampaigns, validateInput(advertisingAdminCreateInputSchema), async c => {
    const v = c.get("validatedInput") as z.infer<typeof advertisingAdminCreateInputSchema>;
    const now = Date.now(), campaignId = ulid(), creativeId = ulid(), adminId = c.get("auth").userId;
    await c.env.DB.batch([
      c.env.DB.prepare("INSERT INTO advertising_campaigns(id,owner_id,name,objective,budget_minor,starts_at,ends_at,status,reviewed_by,reviewed_at,activated_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'approved',?,?,NULL,?,?)").bind(campaignId, adminId, v.name, v.objective, v.budgetMinor, v.startsAt, v.endsAt, adminId, now, now, now),
      c.env.DB.prepare("INSERT INTO advertising_creatives(id,campaign_id,owner_id,title,asset_id,destination_url,status,reviewed_by,reviewed_at,created_at,updated_at) VALUES(?,?,?,?,?,?,'approved',?,?,?,?)").bind(creativeId, campaignId, adminId, v.title, v.assetId, v.destinationUrl, adminId, now, now, now),
    ]);
    return c.json({ id: campaignId, creativeId, status: "approved", activated: false }, 201);
  });
  app.patch(base + "/admin/campaigns/:id/schedule", auth, admin, manageCampaigns, validateInput(advertisingScheduleInputSchema), async c => {
    const id = idParam(c), v = c.get("validatedInput") as z.infer<typeof advertisingScheduleInputSchema>, now = Date.now();
    const result = await c.env.DB.prepare("UPDATE advertising_campaigns SET starts_at=?,ends_at=?,updated_at=? WHERE id=? AND status IN ('approved','paused')").bind(v.startsAt, v.endsAt, now, id).run();
    if (result.meta.changes !== 1) {
      const exists = await c.env.DB.prepare("SELECT id FROM advertising_campaigns WHERE id=?").bind(id).first();
      if (!exists) throw new NotFoundError("Campaign not found");
      throw new ConflictError("Only approved or paused campaigns can be rescheduled");
    }
    return c.json({ id, startsAt: v.startsAt, endsAt: v.endsAt });
  });
  app.post(base + "/admin/campaigns/:id/activate", auth, admin, manageCampaigns, validateInput(emptyInputSchema, "none"), async c => {
    const id = idParam(c), now = Date.now();
    const result = await c.env.DB.prepare("UPDATE advertising_campaigns SET status='approved',activated_at=?,updated_at=? WHERE id=? AND status IN ('approved','paused') AND EXISTS (SELECT 1 FROM advertising_creatives WHERE campaign_id=? AND status='approved')").bind(now, now, id, id).run();
    if (result.meta.changes !== 1) {
      const exists = await c.env.DB.prepare("SELECT id FROM advertising_campaigns WHERE id=?").bind(id).first();
      if (!exists) throw new NotFoundError("Campaign not found");
      throw new ConflictError("Campaign must be approved and have an approved creative before activation");
    }
    return c.json({ id, status: "approved", activated: true });
  });
  app.post(base + "/admin/campaigns/:id/pause", auth, admin, manageCampaigns, validateInput(emptyInputSchema, "none"), async c => {
    const id = idParam(c), now = Date.now();
    const result = await c.env.DB.prepare("UPDATE advertising_campaigns SET status='paused',activated_at=NULL,updated_at=? WHERE id=? AND status='approved' AND activated_at IS NOT NULL").bind(now, id).run();
    if (result.meta.changes !== 1) {
      const exists = await c.env.DB.prepare("SELECT id FROM advertising_campaigns WHERE id=?").bind(id).first();
      if (!exists) throw new NotFoundError("Campaign not found");
      throw new ConflictError("Only an active approved campaign can be paused");
    }
    return c.json({ id, status: "paused", activated: false });
  });
  app.delete(base + "/admin/campaigns/:id", auth, admin, manageCampaigns, validateInput(emptyInputSchema, "none"), async c => {
    const id = idParam(c);
    const result = await c.env.DB.prepare("DELETE FROM advertising_campaigns WHERE id=?").bind(id).run();
    if (result.meta.changes !== 1) throw new NotFoundError("Campaign not found");
    return c.body(null, 204);
  });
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
  app.get(base + "/campaigns/:id/report", auth, requester, submitRequests, validateInput(emptyInputSchema, "none"), async c => {
    await activeUser(c); const id = idParam(c); await ownedCampaign(c,id);
    const rows = await c.env.DB.prepare("SELECT event_type,surface,COUNT(*) AS total FROM advertising_events WHERE campaign_id=? GROUP BY event_type,surface").bind(id).all();
    return c.json({ campaignId:id, events:rows.results });
  });
}
