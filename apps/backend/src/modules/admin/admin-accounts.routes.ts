import { Hono } from "hono";
import { ulid } from "ulid";
import { z } from "zod";
import { emptyInputSchema } from "@amal/schemas";
import { ConflictError, ForbiddenError, NotFoundError } from "@amal/errors";
import { validateInput, requireUlidParam } from "../../http";
import { accountsAuth, getAccountById, listAccountsForAdmin, prepareAdminRoleChange, prepareAdminStatusChange } from "../accounts";
import type { AppEnv } from "../../types";
import { prepareAuditEvent } from "../../audit";
import { executeAdminBatch } from "./services/transaction.service";
const accountRolesSchema = z.object({ roles: z.array(z.enum(["customer","artisan","admin"])).min(1).max(3).refine(values => new Set(values).size === values.length, "Duplicate roles are not allowed"), reason: z.string().trim().max(1000).optional() }).strict();
const accountStatusSchema = z.object({ status: z.enum(["active","suspended"]), reason: z.string().trim().max(1000).optional() }).strict();
export function registerAdminAccountRoutes(app: Hono<AppEnv>) {
 const auth=accountsAuth.requireAuth(),superAdmin=accountsAuth.requireRole(["super_admin"]),readAccounts=accountsAuth.requirePermission("accounts:read:any");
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
  const normalizedCurrent=[...current].sort();
  const normalizedNext=[...input.roles].sort();
  if(normalizedNext.join(",")===normalizedCurrent.join(","))return c.json({id,roles:current,changed:false});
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


}
