import {Hono,type Context} from "hono";
import {BadRequestError,ConflictError,ForbiddenError,NotFoundError} from "@amal/errors";
import {emptyInputSchema,reelCommentSchema,reelDraftSchema,reelReportSchema,reelsFeedQuerySchema,reelReviewSchema,reelReportReviewSchema,type ReelCommentInput,type ReelDraftInput,type ReelReportInput,type ReelReviewInput,type ReelReportReviewInput,type ReelsFeedQuery} from "@amal/schemas";
import {requireUlidParam,validateInput} from "../../http";
import type {AppEnv} from "../../types";
import {accountsAuth,getAccountById} from "../accounts";
import {getArtisanProfile} from "../artisans";
import {ReelsService} from "./services/reels.service";
import type {ReelPublisherType} from "./repositories/reels.repository";
const service=(c:Context<AppEnv>)=>new ReelsService(c.env.DB);
function reelId(c:Context<AppEnv>){return requireUlidParam(c, "id");}
function validPublisherId(id:string){return /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(id);}
async function activeAccount(c:Context<AppEnv>,role?:"artisan"|"admin"){
 const a=await getAccountById(c.env.DB,c.get("auth").userId);
 if(!a||a.user.status!=="active")throw new ForbiddenError("Active account required");
 if(role&&!a.roles.includes(role)&&!(role==="admin"&&a.roles.includes("super_admin")))throw new ForbiddenError("Current account role is not allowed");
 return a;
}
async function ensureOwner(c:Context<AppEnv>,id:string){
 const r=await service(c).getById(id);if(!r)throw new NotFoundError("Reel not found");
 const account=await activeAccount(c);
 const canManagePublisher=r.publisher_type==="artisan"?account.roles.includes("artisan"):account.roles.some(role=>role==="admin"||role==="super_admin");
 if(!canManagePublisher||r.publisher_id!==c.get("auth").userId)throw new ForbiddenError("Only the publisher can manage this Reel");
 return r;
}
async function assertFollowTarget(c:Context<AppEnv>,type:ReelPublisherType,publisherId:string){
 if(type==="artisan"){
  const target=await getAccountById(c.env.DB,publisherId);
  const profile=await getArtisanProfile(c.env.DB,publisherId);
  if(!target||target.user.status!=="active"||!target.roles.includes("artisan")||!profile||profile.approval_status!=="approved"||(!profile.is_available&&!profile.is_showcase))throw new NotFoundError("Publisher not found");
  return;
 }
 const target=await getAccountById(c.env.DB,publisherId);
 if(!target||target.user.status!=="active"||!target.roles.some(role=>role==="admin"||role==="super_admin"))throw new NotFoundError("Publisher not found");
}
export function registerReelsRoutes(app:Hono<AppEnv>){
 const auth = accountsAuth.requireAuth();
 const interactionRoles = accountsAuth.requireRole(["customer", "artisan", "admin", "super_admin"]);
 const interact = accountsAuth.requirePermission("reels:interact");
 const publisher = accountsAuth.requireRole(["artisan", "admin", "super_admin"]);
 const publish = accountsAuth.requirePermission("reels:publish");
 const admin = accountsAuth.requireRole(["admin", "super_admin"]);
 const moderate = accountsAuth.requirePermission("admin:moderation:manage");
 app.get("/api/v1/reels/feed",validateInput(reelsFeedQuerySchema,"query"),async c=>{
  const q=c.get("validatedInput") as ReelsFeedQuery,parts=q.cursor?.split(":");
  const rows=await service(c).getFeed(parts?{publishedAt:Number(parts[0]),id:parts[1]}:undefined,q.limit+1);
  const more=rows.length>q.limit,items=more?rows.slice(0,q.limit):rows,last=items[items.length-1] as Record<string,unknown>|undefined;
  return c.json({items,nextCursor:more&&last?String(last.published_at)+":"+String(last.reel_id):null});
 });
 app.get("/api/v1/reels/following",auth,interactionRoles,interact,validateInput(emptyInputSchema,"none"),async c=>{await activeAccount(c);return c.json({items:await service(c).listFollowing(c.get("auth").userId)});});
 app.get("/api/v1/reels/followers/artisan/:id/count",validateInput(emptyInputSchema,"none"),async c=>{
  const id=c.req.param("id")??"";
  if(!validPublisherId(id))throw new NotFoundError("Publisher not found");
  await assertFollowTarget(c,"artisan",id);
  return c.json({count:await service(c).countFollowers("artisan",id)});
 });
 app.get("/api/v1/reels/:id",validateInput(emptyInputSchema,"none"),async c=>{const r=await service(c).getPublic(reelId(c));if(!r)throw new NotFoundError("Reel not found");return c.json({reel:r});});
 app.get("/api/v1/reels/:id/comments",validateInput(emptyInputSchema,"none"),async c=>{const id=reelId(c);if(!await service(c).getPublic(id))throw new NotFoundError("Reel not found");return c.json({comments:await service(c).listComments(id)});});
 app.post("/api/v1/reels/drafts",auth,publisher,publish,validateInput(reelDraftSchema),async c=>{
  const a=await activeAccount(c);
  const publisherType:ReelPublisherType=a.roles.includes("artisan")?"artisan":"admin";
  if(publisherType==="artisan"&&!await getArtisanProfile(c.env.DB,a.user.id))throw new ForbiddenError("Artisan profile is required");
  const v=c.get("validatedInput") as ReelDraftInput;
  const media = await c.env.DB.prepare("SELECT id FROM r2_media_assets WHERE id=? AND owner_id=? AND media_type='reel_video' AND status='ready' LIMIT 1").bind(v.mediaAssetId,a.user.id).first<{id:string}>();
  if(!media)throw new ForbiddenError("A completed video upload owned by this account is required");
  return c.json(await service(c).createDraft({publisherType,publisherId:a.user.id,createdBy:a.user.id,mediaAssetId:v.mediaAssetId,caption:v.caption,isFree:true}),201);
 });
 app.get("/api/v1/reels/me/library",auth,publisher,publish,validateInput(emptyInputSchema,"none"),async c=>{const a=await activeAccount(c);const publisherType:ReelPublisherType=a.roles.includes("artisan")?"artisan":"admin";return c.json({items:await service(c).listOwnerLibrary(publisherType,a.user.id)});});
 app.post("/api/v1/reels/:id/submit",auth,publisher,publish,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c);
  const id=reelId(c),r=await ensureOwner(c,id);
  if(r.publication_state!=="draft"&&r.publication_state!=="processing")throw new ConflictError("Reel is not eligible for review");
  const media=await c.env.DB.prepare("SELECT id FROM r2_media_assets WHERE id=? AND owner_id=? AND media_type='reel_video' AND status='ready' LIMIT 1").bind(r.media_asset_id,c.get("auth").userId).first<{id:string}>();
  if(!media)throw new ConflictError("A completed video upload is required before review");
  if(r.publication_state==="draft")await service(c).submitDraftForReview(id);
  else await service(c).transitionPublication(id,"processing","pending_review");
  return c.json({id,state:"pending_review"});
 });
 app.delete("/api/v1/reels/:id",auth,publisher,publish,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c);const id=reelId(c),r=await ensureOwner(c,id);
  await service(c).transitionPublication(id,r.publication_state,"deleted");
  const media=await c.env.DB.prepare("SELECT object_key FROM r2_media_assets WHERE id=? AND owner_id=? AND status='ready'").bind(r.media_asset_id,c.get("auth").userId).first<{object_key:string}>();
  const shared=await c.env.DB.prepare("SELECT 1 AS found FROM reels WHERE media_asset_id=? AND id!=? AND publication_state!='deleted' LIMIT 1").bind(r.media_asset_id,id).first<{found:number}>();
  if(media&&!shared&&c.env.MEDIA_BUCKET){
    await c.env.MEDIA_BUCKET.delete(media.object_key);
    await c.env.DB.prepare("UPDATE r2_media_assets SET status='deleted',updated_at=? WHERE id=?").bind(Date.now(),r.media_asset_id).run();
  }
  return c.body(null,204);
 });
 app.post("/api/v1/reels/:id/like",auth,interactionRoles,interact,validateInput(emptyInputSchema,"none"),async c=>{await activeAccount(c);const id=reelId(c);if(!await service(c).getPublic(id))throw new NotFoundError("Reel not found");const changed=await service(c).like(id,c.get("auth").userId);return c.json({liked:true,changed});});
 app.delete("/api/v1/reels/:id/like",auth,interactionRoles,interact,validateInput(emptyInputSchema,"none"),async c=>{await activeAccount(c);return c.json({liked:false,changed:await service(c).unlike(reelId(c),c.get("auth").userId)});});
 app.post("/api/v1/reels/:id/view",auth,interactionRoles,interact,validateInput(emptyInputSchema,"none"),async c=>{await activeAccount(c);const id=reelId(c);if(!await service(c).getPublic(id))throw new NotFoundError("Reel not found");return c.json({recorded:await service(c).recordView(id,c.get("auth").userId)});});
 app.post("/api/v1/reels/:id/comments",auth,interactionRoles,interact,validateInput(reelCommentSchema),async c=>{
  await activeAccount(c);const id=reelId(c),v=c.get("validatedInput") as ReelCommentInput;
  try{return c.json({id:await service(c).addComment(id,c.get("auth").userId,v.body)},201);}catch(e){if(e instanceof Error&&e.message==="REEL_NOT_PUBLIC")throw new NotFoundError("Reel not found");throw e;}
 });
 app.post("/api/v1/reels/:id/report",auth,interactionRoles,interact,validateInput(reelReportSchema),async c=>{
  await activeAccount(c);const id=reelId(c);if(!await service(c).getPublic(id))throw new NotFoundError("Reel not found");
  const v=c.get("validatedInput") as ReelReportInput;
  try{return c.json({id:await service(c).report(id,c.get("auth").userId,v.reason,v.details),status:"pending"},201);}catch(e){if(e instanceof Error&&e.message==="REEL_NOT_PUBLIC")throw new NotFoundError("Reel not found");if(e instanceof Error&&/UNIQUE constraint failed/.test(e.message))throw new ConflictError("You have already reported this Reel");throw e;}
 });
 app.get("/api/v1/reels/followers/artisan/:publisherId/count",validateInput(emptyInputSchema,"none"),async c=>{
  const id=c.req.param("publisherId")??"";
  if(!validPublisherId(id))throw new NotFoundError("Publisher not found");
  await assertFollowTarget(c,"artisan",id);
  return c.json({count:await service(c).countFollowers("artisan",id)});
 });
 app.post("/api/v1/reels/follow/:type/:publisherId",auth,interactionRoles,interact,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c);const type=c.req.param("type") as ReelPublisherType,id=c.req.param("publisherId")??"";
  if(!["artisan","admin"].includes(type)||!validPublisherId(id))throw new BadRequestError("Invalid publisher");
  if(id===c.get("auth").userId)throw new BadRequestError("You cannot follow yourself");
  await assertFollowTarget(c,type,id);
  await service(c).follow(c.get("auth").userId,type,id);
  return c.json({following:true});
 });
 app.delete("/api/v1/reels/follow/:type/:publisherId",auth,interactionRoles,interact,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c);const type=c.req.param("type") as ReelPublisherType,id=c.req.param("publisherId")??"";
  if(!["artisan","admin"].includes(type)||!validPublisherId(id))throw new BadRequestError("Invalid publisher");
  return c.json({following:false,changed:await service(c).unfollow(c.get("auth").userId,type,id)});
 });
 app.get("/api/v1/admin/reels/pending",auth,admin,moderate,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c,"admin");return c.json({items:await service(c).listPendingReview()});
 });
 app.patch("/api/v1/admin/reels/:id/review",auth,admin,moderate,validateInput(reelReviewSchema),async c=>{
  const a=await activeAccount(c,"admin"),id=reelId(c),r=await service(c).getById(id);if(!r||r.publication_state!=="pending_review")throw new NotFoundError("Pending Reel not found");
  const v=c.get("validatedInput") as ReelReviewInput;await service(c).transitionPublication(id,"pending_review",v.decision==="approve"?"published":"rejected",a.user.id);
  return c.json({id,state:v.decision==="approve"?"published":"rejected"});
 });
 app.get("/api/v1/admin/reels/reports",auth,admin,moderate,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c,"admin");return c.json({items:await service(c).listOpenReports()});
 });
 app.patch("/api/v1/admin/reels/reports/:id/review",auth,admin,moderate,validateInput(reelReportReviewSchema),async c=>{
  const a=await activeAccount(c,"admin"),id=reelId(c),v=c.get("validatedInput") as ReelReportReviewInput;
  if(!await service(c).reviewReport(id,a.user.id,v.status,v.note))throw new ConflictError("Report is missing, already closed, or was updated concurrently");
  return c.json({id,status:v.status});
 });
 app.get("/api/v1/admin/reels/moderation-audit",auth,admin,moderate,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c,"admin");return c.json({items:await service(c).listModerationAudit()});
 });
 app.get("/api/v1/admin/reels/publication-audit",auth,admin,moderate,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c,"admin");return c.json({items:await service(c).listPublicationAudit()});
 });
}
