import { AdvertisingService } from "./services/advertising.service";
export { registerAdvertisingRoutes } from "./advertising.routes";
export { advertisingReviewInputSchema } from "./advertising.schemas";

export async function getAdvertisingMetrics(db: D1Database) {
  return db.prepare(`
    SELECT COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN status='approved' THEN 1 ELSE 0 END),0) AS approved,
      COALESCE(SUM(CASE WHEN status='pending_review' THEN 1 ELSE 0 END),0) AS pending
    FROM advertising_campaigns
  `).first<{total:number;approved:number;pending:number}>();
}

export function prepareCampaignReviewStatements(db: D1Database, input: {
  campaignId: string; adminId: string; status: "approved" | "rejected"; note: string | null; now: number; requestId: string;
}) {
  return new AdvertisingService(db).prepareCampaignReviewStatements(input);
}

export async function getCampaignReviewStatus(db: D1Database, campaignId: string) {
  return db.prepare("SELECT status FROM advertising_campaigns WHERE id=?").bind(campaignId).first<{ status: string }>();
}
