import { ulid } from "ulid";
import { ReelsRepositoryCore } from "./reels.repository.core";

export class ReelsInteractionsRepository extends ReelsRepositoryCore {
  async like(reelId:string,userId:string,now=Date.now()):Promise<boolean>{
    const r=await this.db.batch([
      this.db.prepare("INSERT OR IGNORE INTO reel_interactions(reel_id,user_id,kind,created_at) SELECT ?,?,'like',? WHERE EXISTS(SELECT 1 FROM reels_feed f JOIN reels r ON r.id=f.reel_id WHERE f.reel_id=? AND r.publication_state='published' AND r.distribution_state='active' AND r.is_active=1 AND (f.distribution_ends_at IS NULL OR f.distribution_ends_at>?))").bind(reelId,userId,now,reelId,now),
      this.db.prepare("UPDATE reels SET like_count=like_count+1 WHERE id=? AND changes()=1").bind(reelId),
    ]);return r[0].meta.changes===1;
  }

  async unlike(reelId:string,userId:string):Promise<boolean>{
    const r=await this.db.batch([
      this.db.prepare("DELETE FROM reel_interactions WHERE reel_id=? AND user_id=? AND kind='like'").bind(reelId,userId),
      this.db.prepare("UPDATE reels SET like_count=MAX(0,like_count-1) WHERE id=? AND changes()=1").bind(reelId),
    ]);return r[0].meta.changes===1;
  }

  async recordView(reelId:string,userId:string,now=Date.now()):Promise<boolean>{
    const r=await this.db.batch([
      this.db.prepare(`INSERT INTO reel_interactions(reel_id,user_id,kind,created_at)
        SELECT ?,?,'view',? WHERE EXISTS(
          SELECT 1 FROM reels_feed f JOIN reels reel ON reel.id=f.reel_id
          WHERE f.reel_id=? AND reel.publication_state='published' AND reel.distribution_state='active'
            AND reel.is_active=1 AND (f.distribution_ends_at IS NULL OR f.distribution_ends_at>?)
        )
        ON CONFLICT(reel_id,user_id,kind) DO UPDATE SET created_at=excluded.created_at
        WHERE reel_interactions.created_at < ?`).bind(reelId,userId,now,reelId,now,now-24*60*60*1000),
      this.db.prepare("UPDATE reels SET view_count=view_count+1 WHERE id=? AND changes()=1").bind(reelId),
    ]);return r[0].meta.changes===1;
  }

  async addComment(reelId:string,userId:string,body:string,now=Date.now()):Promise<string>{
    const id=ulid();const r=await this.db.batch([
      this.db.prepare(`INSERT INTO reel_comments(id,reel_id,user_id,body,created_at,updated_at)
        SELECT ?,?,?,?,?,? WHERE EXISTS(
          SELECT 1 FROM reels_feed f JOIN reels reel ON reel.id=f.reel_id
          WHERE f.reel_id=? AND reel.publication_state='published' AND reel.distribution_state='active'
            AND reel.is_active=1 AND (f.distribution_ends_at IS NULL OR f.distribution_ends_at>?)
        )`).bind(id,reelId,userId,body,now,now,reelId,now),
      this.db.prepare("UPDATE reels SET comment_count=comment_count+1 WHERE id=? AND changes()=1").bind(reelId),
    ]);if(r[0].meta.changes!==1)throw new Error("REEL_NOT_PUBLIC");return id;
  }

  async listComments(reelId:string,limit=30){
    const r=await this.db.prepare("SELECT c.id,c.user_id,c.body,c.created_at FROM reel_comments c WHERE c.reel_id=? AND c.status='visible' ORDER BY c.created_at DESC LIMIT ?").bind(reelId,limit).all();return r.results;
  }

  async report(reelId:string,userId:string,reason:string,details?:string,now=Date.now()):Promise<string>{
    const id=ulid();
    const result=await this.db.prepare(`INSERT INTO reel_reports(id,reel_id,reporter_id,reason,details,created_at,updated_at)
      SELECT ?,?,?,?,?,?,? WHERE EXISTS(
        SELECT 1 FROM reels_feed f JOIN reels reel ON reel.id=f.reel_id
        WHERE f.reel_id=? AND reel.publication_state='published' AND reel.distribution_state='active'
          AND reel.is_active=1 AND (f.distribution_ends_at IS NULL OR f.distribution_ends_at>?)
      )`).bind(id,reelId,userId,reason,details??null,now,now,reelId,now).run();
    if(result.meta.changes!==1)throw new Error("REEL_NOT_PUBLIC");
    return id;
  }
}
