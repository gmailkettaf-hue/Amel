import { ulid } from "ulid";
import { ReelsInteractionsRepository } from "./reels.repository.interactions";

export class ReelsModerationRepository extends ReelsInteractionsRepository {
  async listPendingReview(limit=100){
    const r=await this.db.prepare("SELECT id,publisher_type,publisher_id,caption,media_asset_id,created_at FROM reels WHERE publication_state='pending_review' ORDER BY created_at ASC LIMIT ?").bind(limit).all();
    return r.results;
  }

  async listOpenReports(limit=100){
    const r=await this.db.prepare("SELECT rr.id,rr.reel_id,rr.reporter_id,rr.reason,rr.details,rr.status,rr.created_at,rr.updated_at,r.publisher_type,r.publisher_id,r.caption FROM reel_reports rr JOIN reels r ON r.id=rr.reel_id WHERE rr.status IN ('pending','reviewing') ORDER BY rr.created_at ASC LIMIT ?").bind(limit).all();
    return r.results;
  }

  async reviewReport(id:string,actorId:string,status:"reviewing"|"resolved"|"dismissed",note?:string,now=Date.now()):Promise<boolean>{
    const current=await this.db.prepare("SELECT status FROM reel_reports WHERE id=? LIMIT 1").bind(id).first<{status:"pending"|"reviewing"|"resolved"|"dismissed"}>();
    if(!current||(current.status!=="pending"&&current.status!=="reviewing"))return false;
    const r=await this.db.batch([
      this.db.prepare("UPDATE reel_reports SET status=?,updated_at=? WHERE id=? AND status=?").bind(status,now,id,current.status),
      this.db.prepare("INSERT INTO reel_moderation_audit(id,report_id,reel_id,actor_id,from_status,to_status,note,created_at) SELECT ?,rr.id,rr.reel_id,?,?,?,?,? FROM reel_reports rr WHERE rr.id=? AND changes()=1").bind(ulid(),actorId,current.status,status,note??null,now,id),
    ]);
    return r[0].meta.changes===1;
  }

  async listModerationAudit(limit=100){
    const r=await this.db.prepare("SELECT id,report_id,reel_id,actor_id,from_status,to_status,note,created_at FROM reel_moderation_audit ORDER BY created_at DESC LIMIT ?").bind(limit).all();
    return r.results;
  }

  async listPublicationAudit(limit=100){
    const r=await this.db.prepare("SELECT id,reel_id,actor_id,from_status,to_status,created_at FROM reel_publication_audit ORDER BY created_at DESC LIMIT ?").bind(limit).all();
    return r.results;
  }
}
