import { ReelsModerationRepository } from "./reels.repository.moderation";
import type { ReelPublisherType } from "./reels.repository.types";

export class ReelsFollowsRepository extends ReelsModerationRepository {
  async countFollowers(type:ReelPublisherType,publisherId:string){
    const result=await this.db.prepare("SELECT COUNT(*) AS count FROM reel_follows WHERE publisher_type=? AND publisher_id=?")
      .bind(type,publisherId).first<{count:number}>();
    return result?.count??0;
  }

  async listFollowing(userId:string){
    const r=await this.db.prepare("SELECT publisher_type,publisher_id,created_at FROM reel_follows WHERE follower_id=? ORDER BY created_at DESC LIMIT 500").bind(userId).all();
    return r.results;
  }

  async follow(userId:string,type:ReelPublisherType,publisherId:string,now=Date.now()):Promise<boolean>{
    const r=await this.db.prepare("INSERT OR IGNORE INTO reel_follows(follower_id,publisher_type,publisher_id,created_at) VALUES(?,?,?,?)").bind(userId,type,publisherId,now).run();return r.meta.changes===1;
  }

  async unfollow(userId:string,type:ReelPublisherType,publisherId:string):Promise<boolean>{
    const r=await this.db.prepare("DELETE FROM reel_follows WHERE follower_id=? AND publisher_type=? AND publisher_id=?").bind(userId,type,publisherId).run();return r.meta.changes===1;
  }
}
