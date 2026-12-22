import { Hono } from "hono";
import { BadRequestError,ForbiddenError,NotFoundError,ValidationError } from "@amal/errors";
import { emptyInputSchema,reelCommentSchema,reelDraftSchema,reelReportSchema,reelsFeedQuerySchema,reelReviewSchema,type ReelCommentInput,type ReelDraftInput,type ReelReportInput,type ReelReviewInput,type ReelsFeedQuery } from "@amal/schemas";
import { validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth,getAccountById } from "../accounts";
import { getArtisanProfile } from "../artisans";
import { ReelsService } from "./services/reels.service";
import type { ReelPublisherType } from "./repositories/reels.repository";
const service=(c:import("hono").Context<AppEnv>)=>new ReelsService(c.env.DB);
function reelId(c:import("hono").Context<AppEnv>){const id=c.req.param("id")??"";if(!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(id))throw new ValidationError([{field:"id",code:"invalid_format"}]);return id;}
async function activeAccount(c:import("hono").Context<AppEnv>){
 const account=await getAccountById(c.env.DB,c.get("auth").userId);
 if(!account||account.user.status!=="active")throw new ForbiddenError("Active account required");
 return account;
}
async function ensureOwner(c:import("hono").Context<AppEnv>,id:string){
 const row=await service(c).getById(id);if(!row)throw new NotFoundError("Reel not found");
 const userId=c.get("auth").userId;
 if(row.publisher_id!==userId||row.publisher_type!=="artisan")throw new ForbiddenError("Only the publisher can manage this Reel");
 return row;
}
export function registerReelsRoutes(app:Hono<AppEnv>){
 const auth=accountsAuth.requireAuth(),artisan=accountsAuth.requireRole(["artisan"]),admin=accountsAuth.requireRole(["admin","super_admin"]),moderate=accountsAuth.requirePermission("admin:moderation:manage");
 app.get("/api/v1/reels/feed",validateInput(reelsFeedQuerySchema,"query"),async c=>{
  const q=c.get("validatedInput") as ReelsFeedQuery;const cursor=q.cursor?.split(":");
  const rows=await service(c).getFeed(cursor?{publishedAt:Number(cursor[0]),id:cursor[1]}:undefined,q.limit+1);
  const hasMore=rows.length>q.limit,items=hasMore?rows.slice(0,q.limit):rows,last=items.at(-1) as Record<string,unknown>|undefined;
  return c.json({items,nextCursor:hasMore&&last?`${last.published_at}:${last.reel_id}`:null});
 });
 app.get("/api/v1/reels/:id",validateInput(emptyInputSchema,"none"),async c=>{
  const reel=await service(c).getPublic(reelId(c));if(!reel)throw new NotFoundError("Reel not found");return c.json({reel});
 });
 app.get("/api/v1/reels/:id/comments",validateInput(emptyInputSchema,"none"),async c=>{
  const id=reelId(c);if(!await service(c).getPublic(id))throw new NotFoundError("Reel not found");return c.json({comments:await service(c).listComments(id)});
 });
 app.post("/api/v1/reels/drafts",auth,artisan,validateInput(reelDraftSchema),async c=>{
  const account=await activeAccount(c);const profile=await getArtisanProfile(c.env.DB,account.user.id);
  if(!profile)throw new ForbiddenError("Artisan profile is required");
  const input=c.get("validatedInput") as ReelDraftInput;
  const created=await service(c).createDraft({publisherType:"artisan",publisherId:account.user.id,createdBy:account.user.id,mediaAssetId:input.mediaAssetId,caption:input.caption,isFree:input.isFree});
  return c.json(created,201);
 });
 app.get("/api/v1/reels/me/library",auth,artisan,validateInput(emptyInputSchema,"none"),async c=>{
  const account=await activeAccount(c);return c.json({items:await service(c).listOwnerLibrary("artisan",account.user.id)});
 });
 app.delete("/api/v1/reels/:id",auth,artisan,validateInput(emptyInputSchema,"none"),async c=>{
  const id=reelId(c);const row=await ensureOwner(c,id);await service(c).transitionPublication(id,row.publication_state,"deleted");return c.body(null,204);
 });
 app.post("/api/v1/reels/:id/like",auth,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c);const id=reelId(c);if(!await service(c).getPublic(id))throw new NotFoundError("Reel not found");
  return c.json({liked:await service(c).like(id,c.get("auth").userId)});
 });
 app.delete("/api/v1/reels/:id/like",auth,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c);return c.json({liked:false,changed:await service(c).unlike(reelId(c),c.get("auth").userId)});
 });
 app.post("/api/v1/reels/:id/view",auth,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c);const id=reelId(c);if(!await service(c).getPublic(id))throw new NotFoundError("Reel not found");
  return c.json({recorded:await service(c).recordView(id,c.get("auth").userId)});
 });
 app.post("/api/v1/reels/:id/comments",auth,validateInput(reelCommentSchema),async c=>{
  await activeAccount(c);const id=reelId(c),input=c.get("validatedInput") as ReelCommentInput;
  try{return c.json({id:await service(c).addComment(id,c.get("auth").userId,input.body)},201);}catch(e){if(e instanceof Error&&e.message==="REEL_NOT_PUBLIC")throw new NotFoundError("Reel not found");throw e;}
 });
 app.post("/api/v1/reels/:id/report",auth,validateInput(reelReportSchema),async c=>{
  await activeAccount(c);const id=reelId(c);if(!await service(c).getPublic(id))throw new NotFoundError("Reel not found");
  const input=c.get("validatedInput") as ReelReportInput;return c.json({id:await service(c).report(id,c.get("auth").userId,input.reason,input.details),status:"pending"},201);
 });
 app.post("/api/v1/reels/follow/:type/:publisherId",auth,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c);const type=c.req.param("type") as ReelPublisherType,publisherId=c.req.param("publisherId")??"";
  if(!["artisan","admin"].includes(type)||!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(publisherId))throw new BadRequestError("Invalid publisher");
  if(type==="artisan"&&!await getArtisanProfile(c.env.DB,publisherId))throw new NotFoundError("Publisher not found");
  return c.json({following:await service(c).follow(c.get("auth").userId,type,publisherId)});
 });
 app.delete("/api/v1/reels/follow/:type/:publisherId",auth,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c);const type=c.req.param("type") as ReelPublisherType,publisherId=c.req.param("publisherId")??"";
  if(!["artisan","admin"].includes(type)||!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(publisherId))throw new BadRequestError("Invalid publisher");
  return c.json({following:false,changed:await service(c).unfollow(c.get("auth").userId,type,publisherId)});
 });
 app.get("/api/v1/admin/reels/pending",auth,admin,moderate,validateInput(emptyInputSchema,"none"),async c=>{
  const rows=await c.env.DB.prepare("SELECT * FROM reels WHERE publication_state='pending_review' ORDER BY created_at ASC LIMIT 100").all();return c.json({items:rows.results});
 });
 app.patch("/api/v1/admin/reels/:id/review",auth,admin,moderate,validateInput(reelReviewSchema),async c=>{
  await activeAccount(c);const id=reelId(c),row=await service(c).getById(id);if(!row||row.publication_state!=="pending_review")throw new NotFoundError("Pending Reel not found");
  const input=c.get("validatedInput") as ReelReviewInput;await service(c).transitionPublication(id,"pending_review",input.decision==="approve"?"published":"rejected");
  return c.json({id,state:input.decision==="approve"?"published":"rejected"});
 });
}
