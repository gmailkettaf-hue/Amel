import { ConflictError,NotFoundError } from "@amal/errors";
import { canPublishArtisanReel,canTransitionPublicationState,DEFAULT_REELS_PUBLISHING_POLICY,getAlgeriaDayStart,type ReelPublicationState,type ReelDistributionState,type ReelsPublishingPolicy } from "./reels-policy.service";
import { ReelsRepository,type CreateReelRecord,type ReelPublisherType } from "../repositories/reels.repository";
export class ReelsService {
  private readonly repository:ReelsRepository;
  constructor(db:D1Database,private readonly policy:Readonly<ReelsPublishingPolicy>=DEFAULT_REELS_PUBLISHING_POLICY){
    canPublishArtisanReel(0,policy);this.repository=new ReelsRepository(db);
  }
  async createDraft(input:CreateReelRecord){return {id:await this.repository.createDraft(input)};}
  listOwnerLibrary(type:ReelPublisherType,id:string){return this.repository.listOwnerLibrary(type,id);}
  getById(id:string){return this.repository.getById(id);}
  getFeed(cursor?:{priority:number;publishedAt:number;id:string},limit=12){return this.repository.getFeed(cursor,limit);}
  getPublic(id:string){return this.repository.getPublic(id);}
  like(id:string,userId:string){return this.repository.like(id,userId);}
  unlike(id:string,userId:string){return this.repository.unlike(id,userId);}
  recordView(id:string,userId:string){return this.repository.recordView(id,userId);}
  addComment(id:string,userId:string,body:string){return this.repository.addComment(id,userId,body);}
  listComments(id:string,limit=30){return this.repository.listComments(id,limit);}
  report(id:string,userId:string,reason:string,details?:string){return this.repository.report(id,userId,reason,details);}
  listPendingReview(limit=100){return this.repository.listPendingReview(limit);}
  listOpenReports(limit=100){return this.repository.listOpenReports(limit);}
  reviewReport(id:string,actorId:string,status:"reviewing"|"resolved"|"dismissed",note?:string){return this.repository.reviewReport(id,actorId,status,note);}
  listModerationAudit(limit=100){return this.repository.listModerationAudit(limit);}
  listPublicationAudit(limit=100){return this.repository.listPublicationAudit(limit);}
  updateDistribution(id:string,state:ReelDistributionState,startsAt:number|null,endsAt:number|null){return this.repository.updateDistribution(id,state,startsAt,endsAt);}
  updatePriority(id:string,priority:number){return this.repository.updatePriority(id,priority);}
  countFollowers(type:ReelPublisherType,publisherId:string){return this.repository.countFollowers(type,publisherId);}
  listFollowing(userId:string){return this.repository.listFollowing(userId);}
  follow(userId:string,type:ReelPublisherType,publisherId:string){return this.repository.follow(userId,type,publisherId);}
  unfollow(userId:string,type:ReelPublisherType,publisherId:string){return this.repository.unfollow(userId,type,publisherId);}
  async submitDraftForReview(id:string){
    if(!await this.repository.submitDraftForReview(id))throw new ConflictError("Reel is not eligible for review or its state changed");
  }
  async transitionPublication(id:string,current:ReelPublicationState,next:ReelPublicationState,actorId?:string){
    if(!canTransitionPublicationState(current,next))throw new ConflictError(`Invalid Reel publication transition: ${current} -> ${next}`);
    const now=Date.now();
    if(!await this.repository.transitionPublication(id,current,next,this.policy.artisanReelsPerDay,getAlgeriaDayStart(now),now,actorId)){
      if(next==="published")throw new ConflictError("Artisans may publish one Reel per day. Try again tomorrow, or check whether the Reel state changed.");
      throw new NotFoundError("Reel not found or publication state changed");
    }
  }
}
