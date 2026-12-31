import { Hono } from "hono";
import { ulid } from "ulid";
import { z } from "zod";
import { ConflictError, NotFoundError } from "@amal/errors";
import { emptyInputSchema } from "@amal/schemas";
import { validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth } from "../accounts";
import { AdvertisingService } from "./services/advertising.service";
import { idParam } from "./advertising.helpers";
import { advertisingAdminCreateInputSchema, advertisingReviewInputSchema, advertisingScheduleInputSchema } from "./advertising.schemas";

export function registerAdvertisingAdminRoutes(app: Hono<AppEnv>, base: string): void {
  const auth = accountsAuth.requireAuth();
  const admin = accountsAuth.requireRole(["admin", "super_admin"]);
  const manageCampaigns = accountsAuth.requirePermission("advertising:campaign:manage");
  const moderate = accountsAuth.requirePermission("admin:moderation:manage");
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
      const reviewed = await new AdvertisingService(c.env.DB).reviewCampaign(id, adminId, status, v.note ?? null, now, c.get("requestId"));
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
      const created = await new AdvertisingService(c.env.DB).createAdminCampaign({
        campaignId, creativeId, adminId, name: v.name, objective: v.objective, budgetMinor: v.budgetMinor,
        startsAt: v.startsAt, endsAt: v.endsAt, title: v.title, assetId: v.assetId, destinationUrl: v.destinationUrl,
      }, now);
      if (!created) throw new ConflictError("Admin campaign could not be created; reload and try again");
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
      const deleted = await c.env.DB.prepare("DELETE FROM advertising_campaigns WHERE id=? RETURNING id").bind(id).first<{ id: string }>();
      if (!deleted) throw new NotFoundError("Campaign not found");
      return c.body(null, 204);
    });
}
