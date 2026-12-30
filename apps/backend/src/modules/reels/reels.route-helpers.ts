import type { Context } from "hono";
import { ForbiddenError, NotFoundError } from "@amal/errors";
import type { AppEnv } from "../../types";
import { getAccountById } from "../accounts";
import { getArtisanProfile } from "../artisans";
import { ReelsService } from "./services/reels.service";
import { requireUlidParam } from "../../http";
import type { ReelPublisherType } from "./repositories/reels.repository";
export const service=(c:Context<AppEnv>)=>new ReelsService(c.env.DB);
export function reelId(c:Context<AppEnv>){return requireUlidParam(c,"id");}
export function validPublisherId(id:string){return /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(id);}
export async function activeAccount(c:Context<AppEnv>,role?:"artisan"|"admin"){
 const a=await getAccountById(c.env.DB,c.get("auth").userId);
 if(!a||a.user.status!=="active")throw new ForbiddenError("Active account required");
 if(role&&!a.roles.includes(role)&&!(role==="admin"&&a.roles.includes("super_admin")))throw new ForbiddenError("Current account role is not allowed");
 return a;
}
export async function ensureOwner(c:Context<AppEnv>,id:string){
 const r=await service(c).getById(id);if(!r)throw new NotFoundError("Reel not found");
 const account=await activeAccount(c);
 const canManagePublisher=r.publisher_type==="artisan"?account.roles.includes("artisan"):account.roles.some(role=>role==="admin"||role==="super_admin");
 if(!canManagePublisher||r.publisher_id!==c.get("auth").userId)throw new ForbiddenError("Only the publisher can manage this Reel");
 return r;
}
export async function assertFollowTarget(c:Context<AppEnv>,type:ReelPublisherType,publisherId:string){
 if(type==="artisan"){
  const target=await getAccountById(c.env.DB,publisherId),profile=await getArtisanProfile(c.env.DB,publisherId);
  if(!target||target.user.status!=="active"||!target.roles.includes("artisan")||!profile||profile.approval_status!=="approved"||(!profile.is_available&&!profile.is_showcase))throw new NotFoundError("Publisher not found");
  return;
 }
 const target=await getAccountById(c.env.DB,publisherId);
 if(!target||target.user.status!=="active"||!target.roles.some(role=>role==="admin"||role==="super_admin"))throw new NotFoundError("Publisher not found");
}
