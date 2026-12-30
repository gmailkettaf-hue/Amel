import { Hono } from "hono";
import { z } from "zod";
import { BadRequestError, ConflictError, NotFoundError } from "@amal/errors";
import { ulid } from "ulid";
import { requireUlidParam, validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth } from "../accounts";
import { runOrganizationMutationWithAudit } from "./services/organization-audit.service";
import { requireOrganizationMembership, requireOrganizationRole } from "./access";
import { registerOrganizationInvoiceRoutes } from "./workspace-invoices.routes";

const listSchema = z.object({
  status:z.enum(["open","in_progress","completed","cancelled"]).optional(),
}).strict();

const createWorkOrderSchema = z.object({
  title:z.string().trim().min(3).max(180),
  description:z.string().max(10000).default(""),
  priority:z.enum(["low","normal","high","urgent"]).default("normal"),
  assignedToUserId:z.string().regex(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/).nullable().optional(),
  dueAt:z.number().int().positive().nullable().optional(),
}).strict();

const updateWorkOrderSchema = z.object({
  title:z.string().trim().min(3).max(180).optional(),
  description:z.string().max(10000).optional(),
  status:z.enum(["open","in_progress","completed","cancelled"]).optional(),
  priority:z.enum(["low","normal","high","urgent"]).optional(),
  assignedToUserId:z.string().regex(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/).nullable().optional(),
  dueAt:z.number().int().positive().nullable().optional(),
}).strict().refine(value=>Object.keys(value).length>0);

const commentSchema = z.object({body:z.string().trim().min(1).max(5000)}).strict();

export function registerOrganizationWorkspaceRoutes(app:Hono<AppEnv>) {
  const base="/api/v1/organizations/:organizationId";
  app.get(base+"/work-orders",accountsAuth.requireAuth(),accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),requireOrganizationMembership,validateInput(listSchema,"query"),async c=>{
    const organizationId=requireUlidParam(c,"organizationId");
    const {status}=c.get("validatedInput") as z.infer<typeof listSchema>;
    const rows=status
      ? await c.env.DB.prepare(`SELECT id,reference,title,description,status,priority,assigned_to_user_id,due_at,created_by,created_at,updated_at
          FROM organization_work_orders WHERE organization_id=? AND status=? ORDER BY updated_at DESC LIMIT 100`)
          .bind(organizationId,status).all()
      : await c.env.DB.prepare(`SELECT id,reference,title,description,status,priority,assigned_to_user_id,due_at,created_by,created_at,updated_at
          FROM organization_work_orders WHERE organization_id=? ORDER BY updated_at DESC LIMIT 100`)
          .bind(organizationId).all();
    return c.json({items:rows.results});
  });

  app.post(base+"/work-orders",accountsAuth.requireAuth(),accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),requireOrganizationMembership,validateInput(createWorkOrderSchema),
    requireOrganizationRole("owner","admin","manager"),async c=>{
      const organizationId=requireUlidParam(c,"organizationId");
      const input=c.get("validatedInput") as z.infer<typeof createWorkOrderSchema>;
      const actor=c.get("auth").userId, id=ulid(), now=Date.now(), reference=`WO-${id.slice(-8)}`;
      if(input.assignedToUserId){
        const member=await c.env.DB.prepare(`SELECT 1 FROM organization_memberships
          WHERE organization_id=? AND user_id=? AND status='active'`)
          .bind(organizationId,input.assignedToUserId).first();
        if(!member)throw new BadRequestError("Assignee must be an active member of this organization");
      }
      await runOrganizationMutationWithAudit(c.env.DB,()=>[
        c.env.DB.prepare(`INSERT INTO organization_work_orders
          (id,organization_id,reference,title,description,status,priority,assigned_to_user_id,created_by,due_at,created_at,updated_at)
          VALUES(?,?,?, ?,?,'open',?,?,?,?,?,?)`)
          .bind(id,organizationId,reference,input.title,input.description,input.priority,input.assignedToUserId??null,actor,input.dueAt??null,now,now),
      ],{organizationId,actorUserId:actor,action:"organization.work_order.created",
        targetType:"work_order",targetId:id,requestId:c.get("requestId"),occurredAt:now,
        payload:{reference,title:input.title,priority:input.priority,assignedToUserId:input.assignedToUserId??null}});
      return c.json({id,reference,title:input.title,status:"open",priority:input.priority},201);
    });

  app.patch(base+"/work-orders/:workOrderId",accountsAuth.requireAuth(),accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),requireOrganizationMembership,validateInput(updateWorkOrderSchema),
    requireOrganizationRole("owner","admin","manager"),async c=>{
      const organizationId=requireUlidParam(c,"organizationId"),workOrderId=requireUlidParam(c,"workOrderId");
      const input=c.get("validatedInput") as z.infer<typeof updateWorkOrderSchema>,actor=c.get("auth").userId;
      const current=await c.env.DB.prepare(`SELECT title,description,status,priority,assigned_to_user_id,due_at
        FROM organization_work_orders WHERE organization_id=? AND id=?`)
        .bind(organizationId,workOrderId).first<{title:string;description:string;status:string;priority:string;assigned_to_user_id:string|null;due_at:number|null}>();
      if(!current)throw new NotFoundError("Work order not found");
      if(input.assignedToUserId){
        const member=await c.env.DB.prepare("SELECT 1 FROM organization_memberships WHERE organization_id=? AND user_id=? AND status='active'")
          .bind(organizationId,input.assignedToUserId).first();
        if(!member)throw new BadRequestError("Assignee must be an active member of this organization");
      }
      const allowed:Record<string,string[]>={open:["in_progress","completed","cancelled"],in_progress:["open","completed","cancelled"],completed:[],cancelled:[]};
      if(input.status && input.status!==current.status && !allowed[current.status]?.includes(input.status)){
        throw new ConflictError("Invalid work order status transition");
      }
      const next={title:input.title??current.title,description:input.description??current.description,
        status:input.status??current.status,priority:input.priority??current.priority,
        assignedToUserId:input.assignedToUserId===undefined?current.assigned_to_user_id:input.assignedToUserId,
        dueAt:input.dueAt===undefined?current.due_at:input.dueAt};
      const updatedAt=Date.now();
      await runOrganizationMutationWithAudit(c.env.DB,()=>[
        c.env.DB.prepare(`UPDATE organization_work_orders SET title=?,description=?,status=?,priority=?,
          assigned_to_user_id=?,due_at=?,updated_at=? WHERE organization_id=? AND id=?`)
          .bind(next.title,next.description,next.status,next.priority,next.assignedToUserId,next.dueAt,updatedAt,organizationId,workOrderId),
      ],{organizationId,actorUserId:actor,action:"organization.work_order.updated",
        targetType:"work_order",targetId:workOrderId,requestId:c.get("requestId"),occurredAt:updatedAt,
        payload:{before:current,after:next}});
      return c.json({id:workOrderId,...next});
    });

  app.get(base+"/work-orders/:workOrderId/comments",accountsAuth.requireAuth(),accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),requireOrganizationMembership,validateInput(z.object({}).strict(),"none"),async c=>{
    const organizationId=requireUlidParam(c,"organizationId"),workOrderId=requireUlidParam(c,"workOrderId");
    const exists=await c.env.DB.prepare("SELECT 1 FROM organization_work_orders WHERE organization_id=? AND id=?")
      .bind(organizationId,workOrderId).first();
    if(!exists)throw new NotFoundError("Work order not found");
    const rows=await c.env.DB.prepare(`SELECT id,author_user_id,body,created_at FROM organization_work_order_comments
      WHERE organization_id=? AND work_order_id=? ORDER BY created_at LIMIT 200`)
      .bind(organizationId,workOrderId).all();
    return c.json({items:rows.results});
  });

  app.post(base+"/work-orders/:workOrderId/comments",accountsAuth.requireAuth(),accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),requireOrganizationMembership,requireOrganizationRole("owner","admin","manager","member"),validateInput(commentSchema),async c=>{
    const organizationId=requireUlidParam(c,"organizationId"),workOrderId=requireUlidParam(c,"workOrderId");
    const input=c.get("validatedInput") as z.infer<typeof commentSchema>,actor=c.get("auth").userId;
    const exists=await c.env.DB.prepare("SELECT 1 FROM organization_work_orders WHERE organization_id=? AND id=?")
      .bind(organizationId,workOrderId).first();
    if(!exists)throw new NotFoundError("Work order not found");
    const id=ulid(),now=Date.now();
    await runOrganizationMutationWithAudit(c.env.DB,()=>[
      c.env.DB.prepare(`INSERT INTO organization_work_order_comments(id,organization_id,work_order_id,author_user_id,body,created_at)
        VALUES(?,?,?,?,?,?)`).bind(id,organizationId,workOrderId,actor,input.body,now),
    ],{organizationId,actorUserId:actor,action:"organization.work_order.comment_added",
      targetType:"work_order_comment",targetId:id,requestId:c.get("requestId"),occurredAt:now,
      payload:{workOrderId,bodyLength:input.body.length}});
    return c.json({id,workOrderId,authorUserId:actor,body:input.body,createdAt:now},201);
  });

  registerOrganizationInvoiceRoutes(app);
}
