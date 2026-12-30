import { Hono } from "hono";
import { ulid } from "ulid";
import { publishOutbox, prepareOutboxReplay } from "@amal/events";
import { emptyInputSchema } from "@amal/schemas";
import { ConflictError } from "@amal/errors";
import { requireUlidParam, validateInput } from "../../http";
import { accountsAuth } from "../accounts";
import { getAccountMetrics } from "../accounts";
import { getAdvertisingMetrics } from "../advertising";
import { getReelsMetrics } from "../reels";
import type { AppEnv } from "../../types";
import { prepareAuditEvent } from "../../audit";
import { executeAdminBatch } from "./services/transaction.service";
export function registerAdminOperationsRoutes(app: Hono<AppEnv>) {
 const auth=accountsAuth.requireAuth(),role=accountsAuth.requireRole(["admin","super_admin"]),permission=accountsAuth.requirePermission("admin:moderation:manage");
 app.get("/api/v1/admin/metrics",auth,role,permission,validateInput(emptyInputSchema,"none"),async c=>{
  const [users,campaigns,reels,moderation,outbox,deadLetters]=await Promise.all([
   getAccountMetrics(c.env.DB),
   getAdvertisingMetrics(c.env.DB),
   getReelsMetrics(c.env.DB),
   c.env.DB.prepare("SELECT COUNT(*) AS total,COALESCE(SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END),0) AS pending FROM moderation_queue").first<{total:number;pending:number}>(),
   c.env.DB.prepare("SELECT COALESCE(SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END),0) AS pending,COALESCE(SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END),0) AS failed FROM _outbox").first<{pending:number;failed:number}>(),
   c.env.DB.prepare("SELECT COUNT(*) AS total FROM _outbox_dlq").first<{total:number}>(),
  ]);
  return c.json({
   users:{total:users?.total??0,active:users?.active??0,suspended:users?.suspended??0},
   campaigns:{total:campaigns?.total??0,approved:campaigns?.approved??0,pending:campaigns?.pending??0},
   reels:{total:reels?.total??0,published:reels?.published??0,pending:reels?.pending??0},
   moderation:{total:moderation?.total??0,pending:moderation?.pending??0},
   outbox:{pending:outbox?.pending??0,failed:outbox?.failed??0,deadLetters:deadLetters?.total??0},
  });
 });
 app.get("/api/v1/admin/audit",auth,role,permission,validateInput(emptyInputSchema,"none"),async c=>{
  const rows=await c.env.DB.prepare("SELECT id,admin_id,action,target_type,target_id,reason,created_at FROM admin_actions_log ORDER BY created_at DESC LIMIT 200").all();
  return c.json({items:rows.results});
 });
 app.get("/api/v1/admin/audit-events",auth,role,permission,validateInput(emptyInputSchema,"none"),async c=>{
  const rows=await c.env.DB.prepare("SELECT id,actor_user_id,action,target_type,target_id,request_id,metadata_json,created_at FROM audit_events ORDER BY created_at DESC LIMIT 200").all();
  return c.json({items:rows.results});
 });
 app.get("/api/v1/admin/outbox/summary",auth,role,permission,validateInput(emptyInputSchema,"none"),async c=>{
  const [counts,pending,deadLetters]=await Promise.all([
   c.env.DB.prepare("SELECT status,COUNT(*) AS total FROM _outbox GROUP BY status").all<{status:string;total:number}>(),
   c.env.DB.prepare("SELECT MIN(created_at) AS oldest_pending FROM _outbox WHERE status='pending'").first<{oldest_pending:number|null}>(),
   c.env.DB.prepare("SELECT COUNT(*) AS total FROM _outbox_dlq").first<{total:number}>(),
  ]);
  return c.json({counts:counts.results,oldestPendingAt:pending?.oldest_pending??null,deadLetterCount:deadLetters?.total??0});
 });
 app.get("/api/v1/admin/outbox/dead-letters",auth,role,permission,validateInput(emptyInputSchema,"none"),async c=>{
  const rows=await c.env.DB.prepare("SELECT id,aggregate_id,aggregate_type,event_type,created_at,failed_at,error_message,attempts,partition_key IS NOT NULL AS replayable FROM _outbox_dlq ORDER BY failed_at DESC LIMIT 100").all();
  return c.json({items:rows.results});
 });
 app.post("/api/v1/admin/outbox/dead-letters/:id/replay",auth,role,permission,validateInput(emptyInputSchema,"none"),async c=>{
  const id=requireUlidParam(c, "id");
  const adminId=c.get("auth").userId,now=Date.now();
  const event=await c.env.DB.prepare("SELECT id,aggregate_id,aggregate_type,event_type,schema_version,partition_key,payload,metadata FROM _outbox_dlq WHERE id=? AND partition_key IS NOT NULL")
   .bind(id).first<{id:string;aggregate_id:string;aggregate_type:string;event_type:string;schema_version:number;partition_key:string;payload:string;metadata:string|null}>();
  if(!event)throw new ConflictError("Dead-letter event is missing required replay metadata");
  const results=await executeAdminBatch(c.env.DB,[
   prepareOutboxReplay(c.env.DB,event,now),
   c.env.DB.prepare("DELETE FROM _outbox_dlq WHERE id=? AND changes()=1").bind(id),
   c.env.DB.prepare("INSERT INTO admin_actions_log(id,admin_id,action,target_type,target_id,reason,created_at) SELECT ?,?,'outbox.replayed','outbox_event',?,NULL,? WHERE changes()=1").bind(ulid(),adminId,id,now),
   prepareAuditEvent(c.env.DB,{actorUserId:adminId,action:"admin.outbox.replayed",targetType:"outbox_event",targetId:id,requestId:c.get("requestId"),metadata:{},createdAt:now,onlyIfPreviousChanged:true}),
  ]);
  if(results[0]?.meta.changes!==1)throw new ConflictError("Dead-letter event cannot be replayed or has already changed");
  return c.json({id,status:"pending"});
 });

}
