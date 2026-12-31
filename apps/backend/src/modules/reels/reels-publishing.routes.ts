import { Hono } from "hono";
import type { AppEnv } from "../../types";
import { validateInput } from "../../http";
import { ConflictError, ForbiddenError } from "@amal/errors";
import { emptyInputSchema, reelDraftSchema, type ReelDraftInput } from "@amal/schemas";
import type { ReelPublisherType } from "./repositories/reels.repository";
import { accountsAuth } from "../accounts";
import { getArtisanProfile } from "../artisans";
import { service, reelId, activeAccount, ensureOwner } from "./reels.route-helpers";
export function registerReelPublishingRoutes(app:Hono<AppEnv>){
 const auth=accountsAuth.requireAuth(),publisher=accountsAuth.requireRole(["artisan","admin","super_admin"]),publish=accountsAuth.requirePermission("reels:publish");
 app.post("/api/v1/reels/drafts",auth,publisher,publish,validateInput(reelDraftSchema),async c=>{
  const a=await activeAccount(c);
  const publisherType:ReelPublisherType=a.roles.some(role=>role==="admin"||role==="super_admin")?"admin":"artisan";
  if(publisherType==="artisan"&&!await getArtisanProfile(c.env.DB,a.user.id))throw new ForbiddenError("Artisan profile is required");
  const v=c.get("validatedInput") as ReelDraftInput;
  const media = await c.env.DB.prepare("SELECT id FROM r2_media_assets WHERE id=? AND owner_id=? AND media_type='reel_video' AND status='ready' LIMIT 1").bind(v.mediaAssetId,a.user.id).first<{id:string}>();
  if(!media)throw new ForbiddenError("A completed video upload owned by this account is required");
  const draft=await service(c).createDraft({publisherType,publisherId:a.user.id,createdBy:a.user.id,mediaAssetId:v.mediaAssetId,caption:v.caption,isFree:true});
  if(publisherType==="admin"){
   await service(c).transitionPublication(draft.id,"draft","published",a.user.id);
   return c.json({id:draft.id,state:"published"},201);
  }
  return c.json({id:draft.id,state:"draft"},201);
 });
 app.get("/api/v1/reels/me/library",auth,publisher,publish,validateInput(emptyInputSchema,"none"),async c=>{const a=await activeAccount(c);const publisherType:ReelPublisherType=a.roles.some(role=>role==="admin"||role==="super_admin")?"admin":"artisan";return c.json({items:await service(c).listOwnerLibrary(publisherType,a.user.id)});});
 app.post("/api/v1/reels/:id/submit",auth,publisher,publish,validateInput(emptyInputSchema,"none"),async c=>{
  await activeAccount(c);
  const id=reelId(c),r=await ensureOwner(c,id);
  if(r.publisher_type!=="artisan")throw new ConflictError("Administrator Reels are published directly and do not enter artisan review");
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

}
