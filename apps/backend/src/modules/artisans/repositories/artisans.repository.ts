import { ulid } from "ulid";
import { publishOutbox, publishOutboxIfChanged } from "@amal/events";
import type { ArtisanOfferingCreateInput, ArtisanProfileUpdateInput } from "../schema";
export interface ArtisanProfileRow {
 user_id:string; display_name:string; bio:string|null; commune:string; address_text:string|null; latitude:number|null; longitude:number|null;
 years_experience:number; is_available:number; is_showcase:number; approval_status:"pending"|"approved"|"rejected"; approval_reason:string|null; reviewed_at:number|null; reviewed_by:string|null; created_at:number; updated_at:number;
}
export interface ArtisanOfferingRow {
 id:string; artisan_id:string; category_id:string; item_id:string|null; title:string; description:string|null;
 price_min:number|null; price_max:number|null; price_type:"fixed"|"starting_at"|"quote"; is_active:number; created_at:number; updated_at:number;
}
export class ArtisansRepository {
 constructor(private readonly db:D1Database) {}
 async getProfile(userId:string):Promise<ArtisanProfileRow|null> {
  return this.db.prepare("SELECT * FROM artisan_profiles WHERE user_id=?").bind(userId).first<ArtisanProfileRow>();
 }
 async listPublicIdentities(userIds:string[]):Promise<Map<string,{displayName:string;commune:string}>> {
  const uniqueIds=[...new Set(userIds.filter(Boolean))];
  if(!uniqueIds.length)return new Map();
  const placeholders=uniqueIds.map(()=>"?").join(",");
  const rows=await this.db.prepare(`SELECT user_id,display_name,commune FROM artisan_profiles
    WHERE user_id IN (${placeholders}) AND approval_status='approved' AND is_showcase=0`)
    .bind(...uniqueIds).all<{user_id:string;display_name:string;commune:string}>();
  return new Map(rows.results.map(row=>[row.user_id,{displayName:row.display_name,commune:row.commune}]));
 }
 async createProfile(userId:string, displayName:string, commune:string):Promise<void> {
  const now=Date.now();
  await this.db.batch([
   this.db.prepare("INSERT OR IGNORE INTO artisan_profiles (user_id,display_name,commune,created_at,updated_at) VALUES (?,?,?,?,?)").bind(userId,displayName,commune,now,now),
  ]);
 }
 async updateProfile(userId:string,input:ArtisanProfileUpdateInput):Promise<boolean> {
  const current=await this.getProfile(userId); if(!current) return false;
  const v={displayName:input.displayName??current.display_name,bio:input.bio===undefined?current.bio:input.bio,
   commune:input.commune??current.commune,latitude:input.latitude===undefined?current.latitude:input.latitude,
   longitude:input.longitude===undefined?current.longitude:input.longitude,yearsExperience:input.yearsExperience??current.years_experience,
   isAvailable:input.isAvailable??Boolean(current.is_available)};
  const now=Date.now();
  const result=await this.db.batch([
   this.db.prepare("UPDATE artisan_profiles SET display_name=?,bio=?,commune=?,latitude=?,longitude=?,years_experience=?,is_available=?,updated_at=? WHERE user_id=?")
    .bind(v.displayName,v.bio,v.commune,v.latitude,v.longitude,v.yearsExperience,Number(v.isAvailable),now,userId),
   ...publishOutbox(this.db,{id:ulid(),aggregateId:userId,aggregateType:"Artisan",eventType:"Artisans.ProfileUpdated",schemaVersion:1,partitionKey:userId,payload:{userId},createdAt:now}),
  ]);
  return result[0].meta.changes===1;
 }
 async updateDirectoryAddress(userId:string,addressText:string|null):Promise<boolean> {
  const result=await this.db.prepare("UPDATE artisan_profiles SET address_text=?,updated_at=? WHERE user_id=?").bind(addressText,Date.now(),userId).run();
  return result.meta.changes===1;
 }
 async listAllProfiles():Promise<ArtisanProfileRow[]> {
  const result=await this.db.prepare("SELECT * FROM artisan_profiles ORDER BY created_at DESC LIMIT 500").all<ArtisanProfileRow>();
  return result.results;
 }
 async archiveProfile(userId:string):Promise<boolean> {
  const now=Date.now();
  const result=await this.db.prepare("UPDATE artisan_profiles SET is_available=0,is_showcase=0,updated_at=? WHERE user_id=? AND (is_available<>0 OR is_showcase<>0)")
   .bind(now,userId).run();
  return result.meta.changes===1;
 }
 async listPendingReviews():Promise<ArtisanProfileRow[]> {
  const result=await this.db.prepare("SELECT * FROM artisan_profiles WHERE approval_status='pending' ORDER BY created_at ASC LIMIT 100").all<ArtisanProfileRow>();
  return result.results;
 }
 async reviewProfile(userId:string,actorId:string,decision:"approve"|"reject",reason:string|null):Promise<boolean> {
  const now=Date.now(),next=decision==="approve"?"approved":"rejected";
  const result=await this.db.batch([
   this.db.prepare("UPDATE artisan_profiles SET approval_status=?,approval_reason=?,reviewed_at=?,reviewed_by=?,updated_at=? WHERE user_id=? AND approval_status='pending'").bind(next,reason,now,actorId,now,userId),
   this.db.prepare("INSERT INTO artisan_profile_review_history(id,artisan_id,actor_id,from_status,to_status,reason,created_at) SELECT ?,?,?,'pending',?,?,? WHERE changes()=1").bind(ulid(),userId,actorId,next,reason,now),
  ]);
  return result[0].meta.changes===1;
 }
 async submitForReview(userId:string):Promise<"pending"|"approved"|"rejected"|null> {
  const current=await this.getProfile(userId);if(!current)return null;
  if(current.approval_status==="pending"||current.approval_status==="approved")return current.approval_status;
  const now=Date.now();
  const result=await this.db.batch([
   this.db.prepare("UPDATE artisan_profiles SET approval_status='pending',approval_reason=NULL,reviewed_at=NULL,reviewed_by=NULL,updated_at=? WHERE user_id=? AND approval_status='rejected'").bind(now,userId),
   this.db.prepare("INSERT INTO artisan_profile_review_history(id,artisan_id,actor_id,from_status,to_status,reason,created_at) SELECT ?,?,?,'rejected','pending',NULL,? WHERE changes()=1").bind(ulid(),userId,userId,now),
  ]);
  return result[0].meta.changes===1?"pending":null;
 }
 async listReviewHistory(userId:string) {
  const result=await this.db.prepare("SELECT id,artisan_id,actor_id,from_status,to_status,reason,created_at FROM artisan_profile_review_history WHERE artisan_id=? ORDER BY created_at DESC LIMIT 100").bind(userId).all();
  return result.results;
 }
 async listOfferings(userId:string):Promise<ArtisanOfferingRow[]> {
  const r=await this.db.prepare("SELECT * FROM artisan_service_offerings WHERE artisan_id=? ORDER BY created_at DESC LIMIT 100").bind(userId).all<ArtisanOfferingRow>();
  return r.results;
 }
 async createOffering(userId:string,input:ArtisanOfferingCreateInput):Promise<string> {
  const id=ulid(),now=Date.now();
  await this.db.batch([
   this.db.prepare("INSERT INTO artisan_service_offerings (id,artisan_id,category_id,item_id,title,description,price_min,price_max,price_type,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
    .bind(id,userId,input.categoryId,input.itemId??null,input.title,input.description??null,input.priceMin??null,input.priceMax??null,input.priceType,now,now),
   ...publishOutbox(this.db,{id:ulid(),aggregateId:userId,aggregateType:"ArtisanOffering",eventType:"Artisans.OfferingCreated",schemaVersion:1,partitionKey:userId,payload:{offeringId:id,userId},createdAt:now}),
  ]);
  return id;
 }
 async deactivateOffering(userId:string,id:string):Promise<boolean> {
  const now=Date.now();
  const result=await this.db.batch([
   this.db.prepare("UPDATE artisan_service_offerings SET is_active=0,updated_at=? WHERE id=? AND artisan_id=? AND is_active=1").bind(now,id,userId),
   ...publishOutboxIfChanged(this.db,{id:ulid(),aggregateId:userId,aggregateType:"ArtisanOffering",eventType:"Artisans.OfferingDeactivated",schemaVersion:1,partitionKey:userId,payload:{offeringId:id,userId},createdAt:now}),
  ]);
  return result[0].meta.changes===1;
 }
}