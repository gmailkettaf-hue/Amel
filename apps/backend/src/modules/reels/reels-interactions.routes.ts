import { Hono } from "hono";
import type { AppEnv } from "../../types";
import { validateInput } from "../../http";
import { BadRequestError, ConflictError, NotFoundError } from "@amal/errors";
import { emptyInputSchema, reelCommentSchema, reelReportSchema, type ReelCommentInput, type ReelReportInput } from "@amal/schemas";
import type { ReelPublisherType } from "./repositories/reels.repository";
import { accountsAuth } from "../accounts";
import { service, reelId, activeAccount, validPublisherId, assertFollowTarget } from "./reels.route-helpers";
export function registerReelInteractionRoutes(app:Hono<AppEnv>){
 const auth=accountsAuth.requireAuth(),interactionRoles=accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),interact=accountsAuth.requirePermission("reels:interact");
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

}
