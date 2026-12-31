import { ulid } from "ulid";
import { publishOutboxIfChanged } from "@amal/events";
import { prepareAuditEvent } from "../../../audit";

export class AdvertisingService {
  constructor(private readonly db: D1Database) {}

  async createAdminCampaign(input: {
    campaignId: string;
    creativeId: string;
    adminId: string;
    name: string;
    objective: "awareness" | "traffic" | "leads";
    budgetMinor: number;
    startsAt: number;
    endsAt: number;
    title: string;
    assetId: string;
    destinationUrl: string;
  }, now = Date.now()): Promise<boolean> {
    const results = await this.db.batch([
      this.db.prepare("INSERT INTO advertising_campaigns(id,owner_id,name,objective,budget_minor,starts_at,ends_at,status,reviewed_by,reviewed_at,activated_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'approved',?,?,NULL,?,?)")
        .bind(input.campaignId, input.adminId, input.name, input.objective, input.budgetMinor, input.startsAt, input.endsAt, input.adminId, now, now, now),
      this.db.prepare("INSERT INTO advertising_creatives(id,campaign_id,owner_id,title,asset_id,destination_url,status,reviewed_by,reviewed_at,created_at,updated_at) VALUES(?,?,?,?,?,?,'approved',?,?,?,?)")
        .bind(input.creativeId, input.campaignId, input.adminId, input.title, input.assetId, input.destinationUrl, input.adminId, now, now, now),
    ]);
    return results[0]?.meta.changes === 1 && results[1]?.meta.changes === 1;
  }

  async submitCampaign(campaignId: string, ownerId: string, now = Date.now()): Promise<boolean> {
    const results = await this.db.batch([
      this.db.prepare("UPDATE advertising_campaigns SET status='pending_review',review_note=NULL,updated_at=? WHERE id=? AND owner_id=? AND status IN ('draft','rejected') AND EXISTS (SELECT 1 FROM advertising_creatives WHERE campaign_id=?) AND NOT EXISTS (SELECT 1 FROM advertising_creatives WHERE campaign_id=? AND status NOT IN ('draft','rejected'))")
        .bind(now, campaignId, ownerId, campaignId, campaignId),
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
    requestId = "unknown",
  ): Promise<boolean> {
    const results = await this.db.batch([
      this.db.prepare("UPDATE advertising_campaigns SET status=?,review_note=?,reviewed_by=?,reviewed_at=?,updated_at=? WHERE id=? AND status='pending_review' AND EXISTS (SELECT 1 FROM advertising_creatives WHERE campaign_id=? AND status='pending_review') AND NOT EXISTS (SELECT 1 FROM advertising_creatives WHERE campaign_id=? AND status!='pending_review')")
        .bind(status, note, adminId, now, now, campaignId, campaignId, campaignId),
      this.db.prepare("UPDATE advertising_creatives SET status=?,review_note=?,reviewed_by=?,reviewed_at=?,updated_at=? WHERE campaign_id=? AND status='pending_review' AND changes()=1")
        .bind(status, note, adminId, now, now, campaignId),
      ...publishOutboxIfChanged(this.db, {
        id: ulid(),
        aggregateId: campaignId,
        aggregateType: "AdvertisingCampaign",
        eventType: "Advertising.CampaignReviewed",
        schemaVersion: 1,
        partitionKey: campaignId,
        payload: { campaignId, status, adminId },
        createdAt: now,
      }),
      prepareAuditEvent(this.db, {
        actorUserId: adminId,
        action: "advertising.campaign.reviewed",
        targetType: "advertising_campaign",
        targetId: campaignId,
        requestId,
        metadata: { status },
        createdAt: now,
        onlyIfPreviousChanged: true,
      }),
      this.db.prepare("INSERT INTO admin_actions_log(id,admin_id,action,target_type,target_id,reason,created_at) SELECT ?,?,'advertising.campaign.reviewed','advertising_campaign',?,?,? WHERE changes()=1")
        .bind(ulid(), adminId, campaignId, note, now),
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
