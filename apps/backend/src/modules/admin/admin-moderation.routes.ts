import { Hono } from "hono";
import { ulid } from "ulid";
import { publishOutbox, publishOutboxIfChanged } from "@amal/events";
import { emptyInputSchema, moderationCreateSchema, moderationDecisionSchema, type ModerationCreate, type ModerationDecision } from "@amal/schemas";
import { ConflictError, NotFoundError } from "@amal/errors";
import { requireUlidParam, validateInput } from "../../http";
import { accountsAuth } from "../accounts";
import type { AppEnv } from "../../types";
import { prepareAuditEvent } from "../../audit";
import { executeAdminBatch } from "./services/transaction.service";
export function registerAdminModerationRoutes(app: Hono<AppEnv>) {
 const base="/api/v1/admin/moderation",auth=accountsAuth.requireAuth(),role=accountsAuth.requireRole(["admin","super_admin"]),permission=accountsAuth.requirePermission("admin:moderation:manage");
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
