import { ulid } from "ulid";

export class AdvertisingService {
  constructor(private readonly db: D1Database) {}

  async submitCampaign(campaignId: string, ownerId: string, now = Date.now()): Promise<boolean> {
    const results = await this.db.batch([
      this.db.prepare("UPDATE advertising_campaigns SET status='pending_review',review_note=NULL,updated_at=? WHERE id=? AND owner_id=? AND status IN ('draft','rejected') AND EXISTS (SELECT 1 FROM advertising_creatives WHERE campaign_id=? AND status IN ('draft','rejected'))")
        .bind(now, campaignId, ownerId, campaignId),
      this.db.prepare("UPDATE advertising_creatives SET status='pending_review',review_note=NULL,updated_at=? WHERE campaign_id=? AND status IN ('draft','rejected') AND changes()=1")
        .bind(now, campaignId),
    ]);
    return results[0]?.meta.changes === 1;
  }
  async reviewCampaign(
    campaignId: string,
    adminId: string,
    status: "approved" | "rejected",
    note: string | null,
    now = Date.now(),
  ): Promise<boolean> {
    const results = await this.db.batch([
      this.db.prepare("UPDATE advertising_campaigns SET status=?,review_note=?,reviewed_by=?,reviewed_at=?,updated_at=? WHERE id=? AND status='pending_review' AND EXISTS (SELECT 1 FROM advertising_creatives WHERE campaign_id=? AND status='pending_review') AND NOT EXISTS (SELECT 1 FROM advertising_creatives WHERE campaign_id=? AND status!='pending_review')")
        .bind(status, note, adminId, now, now, campaignId, campaignId, campaignId),
      this.db.prepare("UPDATE advertising_creatives SET status=?,review_note=?,reviewed_by=?,reviewed_at=?,updated_at=? WHERE campaign_id=? AND status='pending_review' AND changes()=1")
        .bind(status, note, adminId, now, now, campaignId),
    ]);
    return results[0]?.meta.changes === 1;
  }

  async recordEvent(input: {
    campaignId: string;
    creativeId: string;
    event: "impression" | "click";
    surface: "core" | "reels";
    nonce: string;
    ipAddress: string;
    now?: number;
  }): Promise<{ recorded: boolean; rateLimited: boolean }> {
    const now = input.now ?? Date.now();
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input.ipAddress));
    const ipHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    const windowStart = Math.floor(now / 60_000) * 60_000;
    const results = await this.db.batch([
      this.db.prepare("DELETE FROM advertising_event_rate_limits WHERE window_start < ?").bind(now - 60 * 60 * 1000),
      this.db.prepare("INSERT INTO advertising_event_rate_limits(ip_hash,window_start,event_count) VALUES(?,?,1) ON CONFLICT(ip_hash,window_start) DO UPDATE SET event_count=event_count+1 WHERE event_count<60")
        .bind(ipHash, windowStart),
      this.db.prepare("INSERT OR IGNORE INTO advertising_events(id,campaign_id,creative_id,event_type,surface,occurred_at,event_nonce) SELECT ?,?,?,?,?,?,? WHERE changes()=1")
        .bind(ulid(), input.campaignId, input.creativeId, input.event, input.surface, now, input.nonce),
    ]);
    if (results[1]?.meta.changes !== 1) return { recorded: false, rateLimited: true };
    return { recorded: results[2]?.meta.changes === 1, rateLimited: false };
  }

}
