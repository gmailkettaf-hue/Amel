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
}
