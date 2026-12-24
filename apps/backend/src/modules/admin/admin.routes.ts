import { executeAdminBatch } from "./services/transaction.service";
import { Hono } from "hono";
import { ulid } from "ulid";
import { z } from "zod";
import { publishOutbox, publishOutboxIfChanged } from "@amal/events";
import { emptyInputSchema, moderationCreateSchema, moderationDecisionSchema, type ModerationCreate, type ModerationDecision } from "@amal/schemas";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@amal/errors";
import { validateInput } from "../../http";
import { accountsAuth } from "../accounts";
import type { AppEnv } from "../../types";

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
   c.env.DB.prepare("SELECT COUNT(*) AS total,COALESCE(SUM(CASE WHEN status='active' THEN 1 ELSE 0 END),0) AS active,COALESCE(SUM(CASE WHEN status='suspended' THEN 1 ELSE 0 END),0) AS suspended FROM users").first<{total:number;active:number;suspended:number}>(),
   c.env.DB.prepare("SELECT COUNT(*) AS total,COALESCE(SUM(CASE WHEN status='approved' THEN 1 ELSE 0 END),0) AS approved,COALESCE(SUM(CASE WHEN status='pending_review' THEN 1 ELSE 0 END),0) AS pending FROM advertising_campaigns").first<{total:number;approved:number;pending:number}>(),
   c.env.DB.prepare("SELECT COUNT(*) AS total,COALESCE(SUM(CASE WHEN publication_state='published' AND is_active=1 THEN 1 ELSE 0 END),0) AS published,COALESCE(SUM(CASE WHEN publication_state='pending_review' THEN 1 ELSE 0 END),0) AS pending FROM reels").first<{total:number;published:number;pending:number}>(),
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
  const id=c.req.param("id")??"";
  if(!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(id))throw new ValidationError([{field:"id",code:"invalid_format"}]);
  const adminId=c.get("auth").userId,now=Date.now();
  const results=await executeAdminBatch(c.env.DB,[
   c.env.DB.prepare(`INSERT INTO _outbox(id,aggregate_id,aggregate_type,event_type,schema_version,partition_key,payload,metadata,created_at,status,attempts,last_error)
    SELECT d.id,d.aggregate_id,d.aggregate_type,d.event_type,d.schema_version,d.partition_key,d.payload,d.metadata,?,'pending',0,NULL
    FROM _outbox_dlq d WHERE d.id=? AND d.partition_key IS NOT NULL
      AND NOT EXISTS(SELECT 1 FROM _outbox current WHERE current.id=d.id)`).bind(now,id),
   c.env.DB.prepare("DELETE FROM _outbox_dlq WHERE id=? AND changes()=1").bind(id),
   c.env.DB.prepare("INSERT INTO admin_actions_log(id,admin_id,action,target_type,target_id,reason,created_at) SELECT ?,?,'outbox.replayed','outbox_event',?,NULL,? WHERE changes()=1").bind(ulid(),adminId,id,now),
  ]);
  if(results[0]?.meta.changes!==1)throw new ConflictError("Dead-letter event cannot be replayed or has already changed");
  return c.json({id,status:"pending"});
 });
 app.get("/api/v1/admin/users",auth,superAdmin,readAccounts,validateInput(emptyInputSchema,"none"),async c=>{
  const rows=await c.env.DB.prepare(`SELECT u.id,u.phone,u.email,u.display_name,u.status,u.phone_verified_at,u.created_at,COALESCE(GROUP_CONCAT(ur.role, ','), '') AS roles
   FROM users u LEFT JOIN user_roles ur ON ur.user_id=u.id GROUP BY u.id ORDER BY u.created_at DESC LIMIT 100`).all();
  return c.json({users:rows.results});
 });

 app.patch("/api/v1/admin/users/:id/roles",auth,superAdmin,readAccounts,validateInput(accountRolesSchema),async c=>{
  const id=c.req.param("id")??"";
  if(!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(id))throw new ValidationError([{field:"id",code:"invalid_format"}]);
  const input=c.get("validatedInput") as z.infer<typeof accountRolesSchema>,adminId=c.get("auth").userId,now=Date.now();
  const target=await c.env.DB.prepare("SELECT id,status,phone_verified_at FROM users WHERE id=? LIMIT 1").bind(id).first<{id:string;status:string;phone_verified_at:number|null}>();
  if(!target)throw new NotFoundError("Account not found");
  if(target.status!=="active"||target.phone_verified_at===null)throw new ConflictError("Only active, phone-verified accounts can receive role changes");
  const currentRows=await c.env.DB.prepare("SELECT role FROM user_roles WHERE user_id=? ORDER BY role").bind(id).all<{role:string}>();
  const current=currentRows.results.map(row=>row.role);
  if(current.includes("super_admin"))throw new ForbiddenError("The super administrator role is immutable here");
  if([...input.roles].sort().join(",")===current.join(","))return c.json({id,roles:current,changed:false});
  const statements=[
   c.env.DB.prepare("DELETE FROM user_roles WHERE user_id=?").bind(id),
   ...input.roles.map(role=>c.env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,?,?)").bind(id,role,now)),
   c.env.DB.prepare("INSERT INTO admin_actions_log(id,admin_id,action,target_type,target_id,reason,created_at) VALUES(?,?,?,'user',?,?,?)").bind(ulid(),adminId,"account.roles.updated",id,input.reason??null,now),
   ...publishOutbox(c.env.DB,{id:ulid(),aggregateId:id,aggregateType:"User",eventType:"Accounts.UserRolesChanged",schemaVersion:1,partitionKey:id,payload:{userId:id,roles:input.roles,adminId},createdAt:now}),
  ];
  await executeAdminBatch(c.env.DB,statements);
  return c.json({id,roles:input.roles,changed:true});
 });
 app.patch("/api/v1/admin/users/:id/status",auth,superAdmin,readAccounts,validateInput(accountStatusSchema),async c=>{
  const id=c.req.param("id")??"";
  if(!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(id))throw new ValidationError([{field:"id",code:"invalid_format"}]);
  const input=c.get("validatedInput") as z.infer<typeof accountStatusSchema>,adminId=c.get("auth").userId,now=Date.now();
  const target=await c.env.DB.prepare("SELECT id,status,phone_verified_at FROM users WHERE id=? LIMIT 1").bind(id).first<{id:string;status:string;phone_verified_at:number|null}>();
  if(!target)throw new NotFoundError("Account not found");
  if(id===adminId&&input.status==="suspended")throw new ForbiddenError("You cannot suspend your own administrator account");
  const targetRoles=await c.env.DB.prepare("SELECT role FROM user_roles WHERE user_id=?").bind(id).all<{role:string}>();
  if(targetRoles.results.some(item=>item.role==="super_admin"))throw new ForbiddenError("Super administrator accounts cannot be suspended here");
  if(input.status==="active"&&target.phone_verified_at===null)throw new ConflictError("An account must complete phone verification before reactivation");
  if(target.status==="pending_verification")throw new ConflictError("Pending verification accounts cannot be activated or suspended through this action");
  if(target.status===input.status)return c.json({id,status:input.status,changed:false});
  const results=await executeAdminBatch(c.env.DB,[
   c.env.DB.prepare("UPDATE users SET status=?,updated_at=? WHERE id=? AND status=? AND NOT EXISTS (SELECT 1 FROM user_roles WHERE user_id=? AND role='super_admin')").bind(input.status,now,id,target.status,id),
   c.env.DB.prepare("INSERT INTO admin_actions_log(id,admin_id,action,target_type,target_id,reason,created_at) SELECT ?,?,?, 'user',?,?,? WHERE changes()=1").bind(ulid(),adminId,"account.status."+input.status,id,input.reason??null,now),
   ...publishOutboxIfChanged(c.env.DB,{id:ulid(),aggregateId:id,aggregateType:"User",eventType:"Accounts.UserStatusChanged",schemaVersion:1,partitionKey:id,payload:{userId:id,status:input.status,adminId},createdAt:now}),
  ]);
  if(results[0]?.meta.changes!==1)throw new ConflictError("Account status changed concurrently; reload and try again");
  return c.json({id,status:input.status,changed:true});
 });

 app.post(base,auth,role,permission,validateInput(moderationCreateSchema),async c=>{const v=c.get("validatedInput") as ModerationCreate,id=ulid(),now=Date.now(),userId=c.get("auth").userId;await executeAdminBatch(c.env.DB,[c.env.DB.prepare("INSERT INTO moderation_queue(id,target_type,target_id,reporter_id,reason,created_at,updated_at) VALUES(?,?,?,?,?,?,?)").bind(id,v.targetType,v.targetId,userId,v.reason,now,now),c.env.DB.prepare("INSERT INTO admin_actions_log(id,admin_id,action,target_type,target_id,reason,created_at) VALUES(?,?,?,?,?,?,?)").bind(ulid(),userId,"moderation.report",v.targetType,v.targetId,v.reason,now),...publishOutbox(c.env.DB,{id:ulid(),aggregateId:id,aggregateType:"ModerationCase",eventType:"Admin.ModerationReported",schemaVersion:1,partitionKey:id,payload:{caseId:id,reporterId:userId},createdAt:now})]);return c.json({id,status:"pending"},201);});
 app.get(base,auth,role,permission,validateInput(emptyInputSchema,"none"),async c=>{const x=await c.env.DB.prepare("SELECT * FROM moderation_queue ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'reviewing' THEN 1 ELSE 2 END,created_at DESC LIMIT 100").all();return c.json({cases:x.results});});
 app.patch(base+"/:id",auth,role,permission,validateInput(moderationDecisionSchema),async c=>{const id=c.req.param("id")??"";if(!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(id))throw new ValidationError([{field:"id",code:"invalid_format"}]);const v=c.get("validatedInput") as ModerationDecision,userId=c.get("auth").userId,now=Date.now();const current=await c.env.DB.prepare("SELECT target_type,target_id,status FROM moderation_queue WHERE id=?").bind(id).first<{target_type:string;target_id:string;status:string}>();if(!current)return c.json({status:404,title:"Moderation case not found"},404);await executeAdminBatch(c.env.DB,[c.env.DB.prepare("UPDATE moderation_queue SET status=?,assigned_admin_id=?,updated_at=? WHERE id=?").bind(v.status,userId,now,id),c.env.DB.prepare("INSERT INTO admin_actions_log(id,admin_id,action,target_type,target_id,reason,created_at) VALUES(?,?,?,?,?,?,?)").bind(ulid(),userId,"moderation."+v.status,current.target_type,current.target_id,v.reason??null,now),...publishOutbox(c.env.DB,{id:ulid(),aggregateId:id,aggregateType:"ModerationCase",eventType:"Admin.ModerationUpdated",schemaVersion:1,partitionKey:id,payload:{caseId:id,status:v.status,adminId:userId},createdAt:now})]);return c.body(null,204);});
}
