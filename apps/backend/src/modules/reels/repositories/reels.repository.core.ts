import { ulid } from "ulid";
import type { ReelPublisherType, ReelRow, CreateReelRecord, ReelPublicationState, ReelDistributionState } from "./reels.repository.types";

export interface ReelFeedRow extends Record<string, unknown> {
  reel_id: string;
  published_at: number;
  admin_priority: number;
}

export class ReelsRepositoryCore {
  constructor(protected readonly db: D1Database) {}
  async createDraft(input:CreateReelRecord,now=Date.now()):Promise<string>{
    const id=ulid();
    await this.db.prepare(`INSERT INTO reels(id,publisher_type,publisher_id,created_by,media_asset_id,caption,publication_state,distribution_state,is_free,is_active,created_at,updated_at)
      VALUES(?,?,?,?,?,?,'draft','paused',?,0,?,?)`).bind(id,input.publisherType,input.publisherId,input.createdBy,input.mediaAssetId,input.caption??null,Number(input.isFree),now,now).run();
    return id;
  }

  getById(id:string):Promise<ReelRow|null>{return this.db.prepare("SELECT * FROM reels WHERE id=? LIMIT 1").bind(id).first<ReelRow>();}

  async listOwnerLibrary(type:ReelPublisherType,publisherId:string):Promise<ReelRow[]>{
    const r=await this.db.prepare("SELECT * FROM reels WHERE publisher_type=? AND publisher_id=? ORDER BY created_at DESC LIMIT 100").bind(type,publisherId).all<ReelRow>();return r.results;
  }

  async getFeed(cursor?:{priority:number;publishedAt:number;id:string},limit=12):Promise<ReelFeedRow[]>{
    const sql=cursor
      ?"SELECT f.*,r.publication_state,r.distribution_state,r.admin_priority,r.like_count,r.view_count,r.comment_count,('/api/v1/reels/media/' || m.id) AS media_url, CASE WHEN m.poster_object_key IS NOT NULL THEN ('/api/v1/reels/media/' || m.id || '/poster') ELSE NULL END AS poster_url FROM reels_feed f JOIN reels r ON r.id=f.reel_id LEFT JOIN r2_media_assets m ON m.id=f.media_asset_id AND m.status='ready' AND m.media_type='reel_video' WHERE r.publication_state='published' AND r.distribution_state='active' AND r.is_active=1 AND (r.admin_priority < ? OR (r.admin_priority = ? AND (f.published_at < ? OR (f.published_at = ? AND f.reel_id < ?)))) AND (f.distribution_ends_at IS NULL OR f.distribution_ends_at > ?) ORDER BY r.admin_priority DESC,f.published_at DESC,f.reel_id DESC LIMIT ?"
      :"SELECT f.*,r.publication_state,r.distribution_state,r.admin_priority,r.like_count,r.view_count,r.comment_count,('/api/v1/reels/media/' || m.id) AS media_url, CASE WHEN m.poster_object_key IS NOT NULL THEN ('/api/v1/reels/media/' || m.id || '/poster') ELSE NULL END AS poster_url FROM reels_feed f JOIN reels r ON r.id=f.reel_id LEFT JOIN r2_media_assets m ON m.id=f.media_asset_id AND m.status='ready' AND m.media_type='reel_video' WHERE r.publication_state='published' AND r.distribution_state='active' AND r.is_active=1 AND (f.distribution_ends_at IS NULL OR f.distribution_ends_at > ?) ORDER BY r.admin_priority DESC,f.published_at DESC,f.reel_id DESC LIMIT ?";
    const now=Date.now();
    const r=cursor?await this.db.prepare(sql).bind(cursor.priority,cursor.priority,cursor.publishedAt,cursor.publishedAt,cursor.id,now,limit).all<ReelFeedRow>():await this.db.prepare(sql).bind(now,limit).all<ReelFeedRow>();
    return r.results;
  }

  async getPublic(id:string):Promise<ReelFeedRow|null>{
    return this.db.prepare("SELECT f.*,r.admin_priority,r.like_count,r.view_count,r.comment_count,('/api/v1/reels/media/' || m.id) AS media_url, CASE WHEN m.poster_object_key IS NOT NULL THEN ('/api/v1/reels/media/' || m.id || '/poster') ELSE NULL END AS poster_url FROM reels_feed f JOIN reels r ON r.id=f.reel_id LEFT JOIN r2_media_assets m ON m.id=f.media_asset_id AND m.status='ready' AND m.media_type='reel_video' WHERE f.reel_id=? AND r.publication_state='published' AND r.distribution_state='active' AND r.is_active=1 AND (f.distribution_ends_at IS NULL OR f.distribution_ends_at>?)").bind(id,Date.now()).first<ReelFeedRow>();
  }

  async submitDraftForReview(id:string,now=Date.now()):Promise<boolean>{
    const r=await this.db.batch([
      this.db.prepare("UPDATE reels SET publication_state='processing',updated_at=? WHERE id=? AND publication_state='draft'").bind(now,id),
      this.db.prepare("UPDATE reels SET publication_state='pending_review',updated_at=? WHERE id=? AND publication_state='processing' AND changes()=1").bind(now,id),
    ]);
    return r[1].meta.changes===1;
  }

  async transitionPublication(id:string,current:ReelPublicationState,next:ReelPublicationState,artisanReelsPerDay:number,algeriaDayStart:number,now=Date.now(),actorId?:string):Promise<boolean>{
    const deleted=next==="deleted";
    const statements:D1PreparedStatement[]=[
      this.db.prepare(`UPDATE reels SET publication_state=?,is_active=CASE WHEN ?='published' THEN 1 WHEN ?=1 THEN 0 ELSE is_active END,
        deleted_at=CASE WHEN ?=1 THEN ? ELSE deleted_at END,published_at=CASE WHEN ?='published' THEN ? ELSE published_at END,
        distribution_state=CASE WHEN ?='published' THEN 'active' ELSE distribution_state END,updated_at=?
        WHERE id=? AND publication_state=? AND (?!='published' OR publisher_type!='artisan' OR
        (SELECT COUNT(*) FROM reels published_today WHERE published_today.publisher_type='artisan'
          AND published_today.publisher_id=reels.publisher_id AND published_today.published_at>=?
          AND published_today.published_at<=?) < ?)`)
        .bind(next,next,Number(deleted),Number(deleted),now,next,now,next,now,id,current,next,algeriaDayStart,now,artisanReelsPerDay),
    ];
    // This table records moderation decisions only; direct administrator publishing is not a review decision.
    if(actorId && current === "pending_review" && (next === "published" || next === "rejected")){
      statements.push(this.db.prepare(`INSERT INTO reel_publication_audit(id,reel_id,actor_id,from_status,to_status,created_at)
        SELECT ?,?,?,?,?,? WHERE changes()=1`).bind(ulid(),id,actorId,current,next,now));
    }
    statements.push(this.db.prepare(`INSERT OR REPLACE INTO reels_feed(reel_id,publisher_type,publisher_id,media_asset_id,caption,published_at,distribution_ends_at,created_at)
      SELECT id,publisher_type,publisher_id,media_asset_id,caption,COALESCE(published_at,?),distribution_ends_at,created_at
      FROM reels WHERE id=? AND ?='published' AND publication_state='published' AND changes()=1`).bind(now,id,next));
    statements.push(this.db.prepare("DELETE FROM reels_feed WHERE reel_id=? AND ?='deleted' AND EXISTS(SELECT 1 FROM reels WHERE id=? AND publication_state='deleted' AND updated_at=?)").bind(id,next,id,now));
    const r=await this.db.batch(statements);return r[0].meta.changes===1;
  }

  async updatePriority(id:string,priority:number,now=Date.now()):Promise<boolean>{
    const result=await this.db.prepare("UPDATE reels SET admin_priority=?,updated_at=? WHERE id=? AND publication_state='published' AND is_active=1")
      .bind(priority,now,id).run();
    return result.meta.changes===1;
  }

  async updateDistribution(id:string,state:ReelDistributionState,startsAt:number|null,endsAt:number|null,now=Date.now()):Promise<boolean>{
    const r=await this.db.batch([
      this.db.prepare("UPDATE reels SET distribution_state=?,distribution_started_at=?,distribution_ends_at=?,updated_at=? WHERE id=? AND publication_state='published' AND is_active=1").bind(state,startsAt,endsAt,now,id),
      this.db.prepare("UPDATE reels_feed SET distribution_ends_at=? WHERE reel_id=? AND changes()=1").bind(endsAt,id),
    ]);return r[0].meta.changes===1;
  }
}
