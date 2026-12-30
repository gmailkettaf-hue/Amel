import { executeAdminBatch } from "./services/transaction.service";
import { Hono } from "hono";
import { ulid } from "ulid";
import { z } from "zod";
import { publishOutbox, publishOutboxIfChanged, prepareOutboxReplay } from "@amal/events";
import { emptyInputSchema, moderationCreateSchema, moderationDecisionSchema, type ModerationCreate, type ModerationDecision } from "@amal/schemas";
import { ConflictError, ForbiddenError, NotFoundError } from "@amal/errors";
import { requireUlidParam, validateInput } from "../../http";
import { accountsAuth, getAccountById, getAccountMetrics, listAccountsForAdmin, prepareAdminRoleChange, prepareAdminStatusChange } from "../accounts";
import { getAdvertisingMetrics } from "../advertising";
import { getReelsMetrics } from "../reels";
import type { AppEnv } from "../../types";
import { prepareAuditEvent } from "../../audit";

const accountRolesSchema = z.object({
 roles: z.array(z.enum(["customer","artisan","admin"])).min(1).max(3).refine(values => new Set(values).size === values.length, "Duplicate roles are not allowed"),
 reason: z.string().trim().max(1000).optional(),
}).strict();

const accountStatusSchema = z.object({
 status: z.enum(["active","suspended"]),
 reason: z.string().trim().max(1000).optional(),
}).strict();

export function registerAdminRoutes(app: Hono<AppEnv>) {
 const base="/api/v1/admin/moderation",auth=accountsAuth.requireAuth(),role=accountsAuth.requireRole(["admin","super_admin"]),permission=accountsAuth.requirePermission("admin:moderation:manage");
 const superAdmin=accountsAuth.requireRole(["super_admin"]),readAccounts=accountsAuth.requirePermission("accounts:read:any");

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
 app.get("/api/v1/admin/users",auth,superAdmin,readAccounts,validateInput(emptyInputSchema,"none"),async c=>{
  const users=await listAccountsForAdmin(c.env.DB);
  return c.json({users});
 });

 app.patch("/api/v1/admin/users/:id/roles",auth,superAdmin,readAccounts,validateInput(accountRolesSchema),async c=>{
  const id=requireUlidParam(c, "id");
  const input=c.get("validatedInput") as z.infer<typeof accountRolesSchema>,adminId=c.get("auth").userId,now=Date.now();
  const account=await getAccountById(c.env.DB,id);
  if(!account)throw new NotFoundError("Account not found");
  if(account.user.status!=="active")throw new ConflictError("Only active accounts can receive role changes");
  const current=account.roles;
  if(current.includes("super_admin"))throw new ForbiddenError("The super administrator role is immutable here");
  if([...input.roles].sort().join(",")===current.join(","))return c.json({id,roles:current,changed:false});
  const statements=[
   ...prepareAdminRoleChange(c.env.DB,{userId:id,roles:input.roles,adminId,now}),
   c.env.DB.prepare("INSERT INTO admin_actions_log(id,admin_id,action,target_type,target_id,reason,created_at) SELECT ?,?,'account.roles.updated','user',?,?,? WHERE changes()=1").bind(ulid(),adminId,id,input.reason??null,now),
   prepareAuditEvent(c.env.DB,{actorUserId:adminId,action:"account.roles.updated",targetType:"user",targetId:id,requestId:c.get("requestId"),metadata:{previousRoles:current,nextRoles:input.roles},createdAt:now,onlyIfPreviousChanged:true}),
  ];
  const results=await executeAdminBatch(c.env.DB,statements);
  if(results[0]?.meta.changes!==1)throw new ConflictError("Account roles changed concurrently; reload and try again");
  return c.json({id,roles:input.roles,changed:true});
 });
 app.patch("/api/v1/admin/users/:id/status",auth,superAdmin,readAccounts,validateInput(accountStatusSchema),async c=>{
  const id=requireUlidParam(c, "id");
  const input=c.get("validatedInput") as z.infer<typeof accountStatusSchema>,adminId=c.get("auth").userId,now=Date.now();
  const account=await getAccountById(c.env.DB,id);
  if(!account)throw new NotFoundError("Account not found");
  if(id===adminId&&input.status==="suspended")throw new ForbiddenError("You cannot suspend your own administrator account");
  if(account.roles.includes("super_admin"))throw new ForbiddenError("Super administrator accounts cannot be suspended here");
  
  if(account.user.status==="pending_verification")throw new ConflictError("Pending verification accounts cannot be activated or suspended through this action");
  if(account.user.status===input.status)return c.json({id,status:input.status,changed:false});
  const results=await executeAdminBatch(c.env.DB,[
   ...prepareAdminStatusChange(c.env.DB,{userId:id,expectedStatus:account.user.status as "active"|"suspended",nextStatus:input.status,adminId,now}),
   c.env.DB.prepare("INSERT INTO admin_actions_log(id,admin_id,action,target_type,target_id,reason,created_at) SELECT ?,?,?, 'user',?,?,? WHERE changes()=1").bind(ulid(),adminId,"account.status."+input.status,id,input.reason??null,now),
   prepareAuditEvent(c.env.DB,{actorUserId:adminId,action:"account.status.changed",targetType:"user",targetId:id,requestId:c.get("requestId"),metadata:{previousStatus:account.user.status,nextStatus:input.status},createdAt:now,onlyIfPreviousChanged:true}),
  ]);
  if(results[0]?.meta.changes!==1)throw new ConflictError("Account status changed concurrently; reload and try again");
  return c.json({id,status:input.status,changed:true});
 });

 app.post(
  base,
  auth,
  role,
  permission,
  validateInput(moderationCreateSchema),
  async c => {
   const v = c.get("validatedInput") as ModerationCreate;
   const id = ulid();
   const now = Date.now();
   const userId = c.get("auth").userId;

   await executeAdminBatch(c.env.DB, [
    c.env.DB.prepare(
     "INSERT INTO moderation_queue(id,target_type,target_id,reporter_id,reason,created_at,updated_at) VALUES(?,?,?,?,?,?,?)",
    ).bind(id, v.targetType, v.targetId, userId, v.reason, now, now),
    c.env.DB.prepare(
     "INSERT INTO admin_actions_log(id,admin_id,action,target_type,target_id,reason,created_at) VALUES(?,?,?,?,?,?,?)",
    ).bind(ulid(), userId, "moderation.report", v.targetType, v.targetId, v.reason, now),
    prepareAuditEvent(c.env.DB, {
     actorUserId: userId,
     action: "moderation.reported",
     targetType: v.targetType,
     targetId: v.targetId,
     requestId: c.get("requestId"),
     metadata: { caseId: id },
     createdAt: now,
     onlyIfPreviousChanged: true,
    }),
    ...publishOutbox(c.env.DB, {
     id: ulid(),
     aggregateId: id,
     aggregateType: "ModerationCase",
     eventType: "Admin.ModerationReported",
     schemaVersion: 1,
     partitionKey: id,
     payload: { caseId: id, reporterId: userId },
     metadata: { requestId: c.get("requestId") },
     createdAt: now,
    }),
   ]);

   return c.json({ id, status: "pending" }, 201);
  },
 );
 app.get(base,auth,role,permission,validateInput(emptyInputSchema,"none"),async c=>{const x=await c.env.DB.prepare("SELECT * FROM moderation_queue ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'reviewing' THEN 1 ELSE 2 END,created_at DESC LIMIT 100").all();return c.json({cases:x.results});});
 app.patch(base+"/:id",auth,role,permission,validateInput(moderationDecisionSchema),async c=>{
  const id=requireUlidParam(c, "id");
  const v=c.get("validatedInput") as ModerationDecision,userId=c.get("auth").userId,now=Date.now();
  const current=await c.env.DB.prepare("SELECT target_type,target_id,status FROM moderation_queue WHERE id=?")
    .bind(id).first<{target_type:string;target_id:string;status:string}>();
  if(!current)throw new NotFoundError("Moderation case not found");
  if(current.status!=="pending"&&current.status!=="reviewing")throw new ConflictError("Moderation case is already closed");
  if(current.status===v.status)return c.body(null,204);
  const results=await executeAdminBatch(c.env.DB,[
    c.env.DB.prepare("UPDATE moderation_queue SET status=?,assigned_admin_id=?,updated_at=? WHERE id=? AND status=?")
      .bind(v.status,userId,now,id,current.status),
    c.env.DB.prepare("INSERT INTO admin_actions_log(id,admin_id,action,target_type,target_id,reason,created_at) SELECT ?,?,?,?,?,?,? WHERE changes()=1")
      .bind(ulid(),userId,"moderation."+v.status,current.target_type,current.target_id,v.reason??null,now),
    prepareAuditEvent(c.env.DB,{actorUserId:userId,action:"moderation.status.changed",targetType:current.target_type,targetId:current.target_id,requestId:c.get("requestId"),metadata:{caseId:id,previousStatus:current.status,nextStatus:v.status},createdAt:now,onlyIfPreviousChanged:true}),
    ...publishOutboxIfChanged(c.env.DB,{id:ulid(),aggregateId:id,aggregateType:"ModerationCase",eventType:"Admin.ModerationUpdated",schemaVersion:1,partitionKey:id,payload:{caseId:id,status:v.status,adminId:userId},metadata:{requestId:c.get("requestId")},createdAt:now}),
  ]);
  if(results[0]?.meta.changes!==1)throw new ConflictError("Moderation case changed concurrently; reload and try again");
  return c.body(null,204);
 });
}
