import { Hono } from "hono";
import { ulid } from "ulid";
import { z } from "zod";
import { ConflictError, NotFoundError } from "@amal/errors";
import { validateInput, requireUlidParam } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth } from "../accounts";
import { advertisingReviewInputSchema, prepareCampaignReviewStatements } from "../advertising";
import { executeAdminBatch } from "./services/transaction.service";

export function registerAdminAdvertisingRoutes(app: Hono<AppEnv>): void {
  app.patch(
    "/api/v1/advertising/admin/campaigns/:id/review",
    accountsAuth.requireAuth(),
    accountsAuth.requireRole(["admin", "super_admin"]),
    accountsAuth.requirePermission("admin:moderation:manage"),
    validateInput(advertisingReviewInputSchema),
    async c => {
      const campaignId = requireUlidParam(c, "id");
      const input = c.get("validatedInput") as z.infer<typeof advertisingReviewInputSchema>;
      const adminId = c.get("auth").userId;
      const current = await c.env.DB.prepare("SELECT status FROM advertising_campaigns WHERE id=?")
        .bind(campaignId).first<{ status: string }>();
      if (!current) throw new NotFoundError("Campaign not found");
      if (current.status !== "pending_review") throw new ConflictError("Campaign is not pending review");

      const now = Date.now();
      const status = input.decision === "approve" ? "approved" : "rejected";
      const results = await executeAdminBatch(c.env.DB, [
        ...prepareCampaignReviewStatements(c.env.DB, {
          campaignId, adminId, status, note: input.note ?? null, now, requestId: c.get("requestId"),
        }),
        c.env.DB.prepare(
          "INSERT INTO admin_actions_log(id,admin_id,action,target_type,target_id,reason,created_at) SELECT ?,?,'advertising.campaign.reviewed','advertising_campaign',?,?,? WHERE changes()=1",
        ).bind(ulid(), adminId, campaignId, input.note ?? null, now),
      ]);
      if (results[0]?.meta.changes !== 1) {
        throw new ConflictError("Campaign or creatives changed concurrently; reload and try again");
      }
      return c.json({ id: campaignId, status });
    },
  );
}
