import { Hono } from "hono";
import { ulid } from "ulid";
import type { AppEnv } from "../../types";
import { emptyInputSchema, reelsFeedQuerySchema, type ReelsFeedQuery } from "@amal/schemas";
import { NotFoundError } from "@amal/errors";
import { accountsAuth } from "../accounts";
import { validateInput } from "../../http";
import { service, reelId, activeAccount, validPublisherId, assertFollowTarget } from "./reels.route-helpers";
export function registerPublicReelsRoutes(app:Hono<AppEnv>){
 const auth=accountsAuth.requireAuth(),interactionRoles=accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),interact=accountsAuth.requirePermission("reels:interact");
 app.post("/api/v1/reels/:id/watch-session",validateInput(emptyInputSchema,"none"),async c=>{
  const id=reelId(c),now=Date.now();
  if(!await service(c).getPublic(id))throw new NotFoundError("Reel not found");
  await c.env.DB.prepare("DELETE FROM reel_watch_sessions WHERE started_at < ?").bind(now-30*24*60*60*1000).run();
  const ip=c.req.header("CF-Connecting-IP")??"unknown",agent=c.req.header("User-Agent")??"";
  const visitorBytes=new TextEncoder().encode(ip+"|"+agent);
  const digest=await crypto.subtle.digest("SHA-256",visitorBytes);
  const visitorHash=Array.from(new Uint8Array(digest),value=>value.toString(16).padStart(2,"0")).join("");
  const visitorWindow=Math.floor(now/(10*60*1000));
  const sessionId=ulid();
  await c.env.DB.prepare("INSERT OR IGNORE INTO reel_watch_sessions(session_id,reel_id,visitor_hash,visitor_window,started_at,last_event_at,last_current_time,watched_seconds,duration_seconds,completed,replay_count) SELECT ?,?,?,?,?,?,0,0,0,0,0 WHERE EXISTS(SELECT 1 FROM reels_feed f JOIN reels r ON r.id=f.reel_id WHERE f.reel_id=? AND r.publication_state='published' AND r.distribution_state='active' AND r.is_active=1 AND (f.distribution_ends_at IS NULL OR f.distribution_ends_at>?))").bind(sessionId,id,visitorHash,visitorWindow,now,now,id,now).run();
  const existing=await c.env.DB.prepare("SELECT session_id FROM reel_watch_sessions WHERE reel_id=? AND visitor_hash=? AND visitor_window=? LIMIT 1").bind(id,visitorHash,visitorWindow).first<{session_id:string}>();
  if(!existing)throw new NotFoundError("Reel not found");
  return c.json({sessionId:existing.session_id},201);
 });
 app.post("/api/v1/reels/:id/watch-session/:sessionId",async c=>{
  const id=reelId(c),sessionId=c.req.param("sessionId")??"";
  if(!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(sessionId))throw new NotFoundError("Watch session not found");
  const body=await c.req.json().catch(()=>null) as {currentTime?:unknown;duration?:unknown}|null;
  const currentTime=body?.currentTime,duration=body?.duration;
  if(typeof currentTime!=="number"||!Number.isFinite(currentTime)||typeof duration!=="number"||!Number.isFinite(duration)||duration<0.5||duration>3600||currentTime<0||currentTime>duration+2)return c.json({accepted:false},400);
  const now=Date.now();
  const update=await c.env.DB.prepare(`UPDATE reel_watch_sessions SET
    watched_seconds=MIN(watched_seconds+MIN(MAX(?-last_current_time,0),MIN(MAX((?-last_event_at)/1000.0,0),15)),?*1.5),
    duration_seconds=?,
    completed=CASE WHEN MIN(watched_seconds+MIN(MAX(?-last_current_time,0),MIN(MAX((?-last_event_at)/1000.0,0),15)),?*1.5)>=?*0.85 AND ?>=?*0.85 THEN 1 ELSE completed END,
    replay_count=replay_count+CASE WHEN ?<last_current_time-2 THEN 1 ELSE 0 END,
    last_current_time=?,last_event_at=?
    WHERE session_id=? AND reel_id=? AND last_event_at<=?-4000
    AND EXISTS(SELECT 1 FROM reels_feed f JOIN reels r ON r.id=f.reel_id WHERE f.reel_id=? AND r.publication_state='published' AND r.distribution_state='active' AND r.is_active=1 AND (f.distribution_ends_at IS NULL OR f.distribution_ends_at>?))`).bind(
      currentTime,now,duration,duration,currentTime,now,duration,duration,currentTime,duration,currentTime,currentTime,now,sessionId,id,now,id,now
    ).run();
  if(update.meta.changes!==1)return c.json({accepted:false});
  const metrics=await c.env.DB.prepare("SELECT watched_seconds,completed,replay_count FROM reel_watch_sessions WHERE session_id=?").bind(sessionId).first<{watched_seconds:number;completed:number;replay_count:number}>();
  return c.json({accepted:true,watchedSeconds:metrics?.watched_seconds??0,completed:Boolean(metrics?.completed),replays:metrics?.replay_count??0});
 });

 app.get("/api/v1/reels/feed",validateInput(reelsFeedQuerySchema,"query"),async c=>{
  const q=c.get("validatedInput") as ReelsFeedQuery,parts=q.cursor?.split(":");
  let cursor:{priority:number;publishedAt:number;id:string}|undefined;
  if(parts?.length===3)cursor={priority:Number(parts[0]),publishedAt:Number(parts[1]),id:parts[2]};
  else if(parts?.length===2){
    const previous=await service(c).getById(parts[1]);
    cursor={priority:previous?.admin_priority??0,publishedAt:Number(parts[0]),id:parts[1]};
  }
  const rows=await service(c).getFeed(cursor,q.limit+1);
  const more=rows.length>q.limit,items=more?rows.slice(0,q.limit):rows,last=items[items.length-1];
  return c.json({items,nextCursor:more&&last?String(last.admin_priority)+":"+String(last.published_at)+":"+last.reel_id:null});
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
