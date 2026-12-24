export { registerAdvertisingRoutes } from "./advertising.routes";

export async function getAdvertisingMetrics(db: D1Database) {
  return db.prepare(`
    SELECT COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN status='approved' THEN 1 ELSE 0 END),0) AS approved,
      COALESCE(SUM(CASE WHEN status='pending_review' THEN 1 ELSE 0 END),0) AS pending
    FROM advertising_campaigns
  `).first<{total:number;approved:number;pending:number}>();
}
