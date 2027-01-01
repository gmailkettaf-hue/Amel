export type ReelPublisherType = "artisan" | "admin";
export type ReelPublicationState = "draft" | "processing" | "pending_review" | "published" | "rejected" | "deleted";
export type ReelDistributionState = "active" | "paused" | "expired" | "suspended";
export interface ReelRow {
  id:string; publisher_type:ReelPublisherType; publisher_id:string; created_by:string; media_asset_id:string;
  caption:string|null; publication_state:ReelPublicationState; distribution_state:ReelDistributionState;
  is_free:number; is_active:number; distribution_started_at:number|null; distribution_ends_at:number|null;
  published_at:number|null; deleted_at:number|null; admin_priority:number; created_at:number; updated_at:number;
  like_count:number; view_count:number; comment_count:number;
}
export interface CreateReelRecord {
  publisherType:ReelPublisherType; publisherId:string; createdBy:string; mediaAssetId:string;
  caption?:string|null; isFree:boolean;
}
