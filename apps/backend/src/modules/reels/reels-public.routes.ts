import { Hono } from "hono";
import type { AppEnv } from "../../types";
import { emptyInputSchema, reelsFeedQuerySchema, type ReelsFeedQuery } from "@amal/schemas";
import { NotFoundError } from "@amal/errors";
import { accountsAuth } from "../accounts";
import { validateInput } from "../../http";
import { service, reelId, activeAccount, validPublisherId, assertFollowTarget } from "./reels.route-helpers";
export function registerPublicReelsRoutes(app:Hono<AppEnv>){
 const auth=accountsAuth.requireAuth(),interactionRoles=accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),interact=accountsAuth.requirePermission("reels:interact");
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

}
