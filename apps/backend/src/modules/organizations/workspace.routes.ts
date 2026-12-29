import { Hono } from "hono";
import { z } from "zod";
import { BadRequestError, ConflictError, NotFoundError } from "@amal/errors";
import { ulid } from "ulid";
import { requireUlidParam, validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth } from "../accounts";
import { appendOrganizationAuditEvent } from "./services/organization-audit.service";
import { requireOrganizationMembership, requireOrganizationRole } from "./access";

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

const createInvoiceSchema = z.object({
  currency:z.enum(["DZD","EUR","USD"]).default("DZD"),
  taxBasisPoints:z.number().int().min(0).max(10000).default(0),
  dueAt:z.number().int().positive().nullable().optional(),
  lines:z.array(z.object({
    description:z.string().trim().min(1).max(240),
    quantityMilli:z.number().int().min(1).max(10000000),
    unitPriceMinor:z.number().int().min(0).max(1000000000),
  }).strict()).min(1).max(50),
}).strict();

const invoiceStatusSchema = z.object({status:z.enum(["issued","void"])}).strict();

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
      await c.env.DB.prepare(`INSERT INTO organization_work_orders
        (id,organization_id,reference,title,description,status,priority,assigned_to_user_id,created_by,due_at,created_at,updated_at)
        VALUES(?,?,?, ?,?,'open',?,?,?,?,?,?)`)
        .bind(id,organizationId,reference,input.title,input.description,input.priority,input.assignedToUserId??null,actor,input.dueAt??null,now,now).run();
      try{
        await appendOrganizationAuditEvent(c.env.DB,{organizationId,actorUserId:actor,action:"organization.work_order.created",
          targetType:"work_order",targetId:id,requestId:c.req.header("CF-Ray")??null,
          payload:{reference,title:input.title,priority:input.priority,assignedToUserId:input.assignedToUserId??null}});
      }catch(error){
        await c.env.DB.prepare("DELETE FROM organization_work_orders WHERE organization_id=? AND id=?").bind(organizationId,id).run();
        throw error;
      }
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
      await c.env.DB.prepare(`UPDATE organization_work_orders SET title=?,description=?,status=?,priority=?,
        assigned_to_user_id=?,due_at=?,updated_at=? WHERE organization_id=? AND id=?`)
        .bind(next.title,next.description,next.status,next.priority,next.assignedToUserId,next.dueAt,Date.now(),organizationId,workOrderId).run();
      try{
        await appendOrganizationAuditEvent(c.env.DB,{organizationId,actorUserId:actor,action:"organization.work_order.updated",
          targetType:"work_order",targetId:workOrderId,requestId:c.req.header("CF-Ray")??null,
          payload:{before:current,after:next}});
      }catch(error){
        await c.env.DB.prepare(`UPDATE organization_work_orders SET title=?,description=?,status=?,priority=?,
          assigned_to_user_id=?,due_at=? WHERE organization_id=? AND id=?`)
          .bind(current.title,current.description,current.status,current.priority,current.assigned_to_user_id,current.due_at,organizationId,workOrderId).run();
        throw error;
      }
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
    accountsAuth.requirePermission("organizations:access"),requireOrganizationMembership,validateInput(commentSchema),async c=>{
    const organizationId=requireUlidParam(c,"organizationId"),workOrderId=requireUlidParam(c,"workOrderId");
    const input=c.get("validatedInput") as z.infer<typeof commentSchema>,actor=c.get("auth").userId;
    const exists=await c.env.DB.prepare("SELECT 1 FROM organization_work_orders WHERE organization_id=? AND id=?")
      .bind(organizationId,workOrderId).first();
    if(!exists)throw new NotFoundError("Work order not found");
    const id=ulid(),now=Date.now();
    await c.env.DB.prepare(`INSERT INTO organization_work_order_comments(id,organization_id,work_order_id,author_user_id,body,created_at)
      VALUES(?,?,?,?,?,?)`).bind(id,organizationId,workOrderId,actor,input.body,now).run();
    try{
      await appendOrganizationAuditEvent(c.env.DB,{organizationId,actorUserId:actor,action:"organization.work_order.comment_added",
        targetType:"work_order_comment",targetId:id,requestId:c.req.header("CF-Ray")??null,
        payload:{workOrderId,bodyLength:input.body.length}});
    }catch(error){
      await c.env.DB.prepare("DELETE FROM organization_work_order_comments WHERE organization_id=? AND id=?").bind(organizationId,id).run();
      throw error;
    }
    return c.json({id,workOrderId,authorUserId:actor,body:input.body,createdAt:now},201);
  });

  app.get(base+"/invoices",accountsAuth.requireAuth(),accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),requireOrganizationMembership,validateInput(z.object({status:z.enum(["draft","issued","void"]).optional()}).strict(),"query"),async c=>{
    const organizationId=requireUlidParam(c,"organizationId");
    const {status}=c.get("validatedInput") as {status?:"draft"|"issued"|"void"};
    const rows=status
      ? await c.env.DB.prepare(`SELECT id,invoice_number,status,currency,subtotal_minor,tax_basis_points,tax_minor,total_minor,due_at,issued_at,created_at
          FROM organization_invoices WHERE organization_id=? AND status=? ORDER BY created_at DESC LIMIT 100`).bind(organizationId,status).all()
      : await c.env.DB.prepare(`SELECT id,invoice_number,status,currency,subtotal_minor,tax_basis_points,tax_minor,total_minor,due_at,issued_at,created_at
          FROM organization_invoices WHERE organization_id=? ORDER BY created_at DESC LIMIT 100`).bind(organizationId).all();
    return c.json({items:rows.results});
  });

  app.post(base+"/invoices",accountsAuth.requireAuth(),accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),requireOrganizationMembership,validateInput(createInvoiceSchema),
    requireOrganizationRole("owner","admin"),async c=>{
      const organizationId=requireUlidParam(c,"organizationId"),actor=c.get("auth").userId;
      const input=c.get("validatedInput") as z.infer<typeof createInvoiceSchema>;
      const id=ulid(),now=Date.now(),invoiceNumber=`INV-${new Date(now).toISOString().slice(0,10).replace(/-/g,"")}-${id.slice(-6)}`;
      const lines=input.lines.map(line=>{
        const amount=line.quantityMilli*line.unitPriceMinor/1000;
        const lineTotal=Math.round(amount);
        if(!Number.isSafeInteger(lineTotal)||lineTotal>10000000000000)throw new BadRequestError("Invoice line amount exceeds the supported limit");
        return {id:ulid(),...line,lineTotal};
      });
      const subtotal=lines.reduce((sum,line)=>sum+line.lineTotal,0);
      const tax=Math.round(subtotal*input.taxBasisPoints/10000);
      const total=subtotal+tax;
      if(!Number.isSafeInteger(subtotal)||!Number.isSafeInteger(tax)||!Number.isSafeInteger(total)||total>100000000000000){
        throw new BadRequestError("Invoice total exceeds the supported limit");
      }
      const statements=[
        c.env.DB.prepare(`INSERT INTO organization_invoices
          (id,organization_id,invoice_number,status,currency,subtotal_minor,tax_basis_points,tax_minor,total_minor,due_at,issued_at,created_by,created_at,updated_at)
          VALUES(?,?,?,'draft',?,?,?,?,?,?,NULL,?,?,?)`)
          .bind(id,organizationId,invoiceNumber,input.currency,subtotal,input.taxBasisPoints,tax,total,input.dueAt??null,actor,now,now),
        ...lines.map(line=>c.env.DB.prepare(`INSERT INTO organization_invoice_lines
          (id,organization_id,invoice_id,description,quantity_milli,unit_price_minor,line_total_minor)
          VALUES(?,?,?,?,?,?,?)`).bind(line.id,organizationId,id,line.description,line.quantityMilli,line.unitPriceMinor,line.lineTotal)),
      ];
      await c.env.DB.batch(statements);
      try{
        await appendOrganizationAuditEvent(c.env.DB,{organizationId,actorUserId:actor,action:"organization.invoice.created",
          targetType:"invoice",targetId:id,requestId:c.req.header("CF-Ray")??null,
          payload:{invoiceNumber,currency:input.currency,subtotalMinor:subtotal,taxMinor:tax,totalMinor:total,lineCount:lines.length}});
      }catch(error){
        await c.env.DB.prepare("DELETE FROM organization_invoices WHERE organization_id=? AND id=?").bind(organizationId,id).run();
        throw error;
      }
      return c.json({id,invoiceNumber,status:"draft",currency:input.currency,subtotalMinor:subtotal,
        taxBasisPoints:input.taxBasisPoints,taxMinor:tax,totalMinor:total,dueAt:input.dueAt??null},201);
    });

  app.get(base+"/invoices/:invoiceId",accountsAuth.requireAuth(),accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),requireOrganizationMembership,validateInput(z.object({}).strict(),"none"),async c=>{
    const organizationId=requireUlidParam(c,"organizationId"),invoiceId=requireUlidParam(c,"invoiceId");
    const invoice=await c.env.DB.prepare(`SELECT id,invoice_number,status,currency,subtotal_minor,tax_basis_points,tax_minor,total_minor,due_at,issued_at,created_at
      FROM organization_invoices WHERE organization_id=? AND id=?`).bind(organizationId,invoiceId).first();
    if(!invoice)throw new NotFoundError("Invoice not found");
    const lines=await c.env.DB.prepare(`SELECT id,description,quantity_milli,unit_price_minor,line_total_minor
      FROM organization_invoice_lines WHERE organization_id=? AND invoice_id=?`).bind(organizationId,invoiceId).all();
    return c.json({invoice,lines:lines.results});
  });

  app.patch(base+"/invoices/:invoiceId/status",accountsAuth.requireAuth(),accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),requireOrganizationMembership,validateInput(invoiceStatusSchema),
    requireOrganizationRole("owner","admin"),async c=>{
      const organizationId=requireUlidParam(c,"organizationId"),invoiceId=requireUlidParam(c,"invoiceId");
      const {status}=c.get("validatedInput") as z.infer<typeof invoiceStatusSchema>,actor=c.get("auth").userId;
      const current=await c.env.DB.prepare("SELECT status,issued_at FROM organization_invoices WHERE organization_id=? AND id=?")
        .bind(organizationId,invoiceId).first<{status:string;issued_at:number|null}>();
      if(!current)throw new NotFoundError("Invoice not found");
      if(current.status==="void"||(current.status==="issued"&&status!=="void")){
        throw new ConflictError("Invalid invoice status transition");
      }
      const now=Date.now(),issuedAt=status==="issued"?now:current.issued_at;
      await c.env.DB.prepare("UPDATE organization_invoices SET status=?,issued_at=?,updated_at=? WHERE organization_id=? AND id=?")
        .bind(status,issuedAt,now,organizationId,invoiceId).run();
      try{
        await appendOrganizationAuditEvent(c.env.DB,{organizationId,actorUserId:actor,action:"organization.invoice.status_changed",
          targetType:"invoice",targetId:invoiceId,requestId:c.req.header("CF-Ray")??null,
          payload:{before:current.status,after:status}});
      }catch(error){
        await c.env.DB.prepare("UPDATE organization_invoices SET status=?,issued_at=? WHERE organization_id=? AND id=?")
          .bind(current.status,current.issued_at,organizationId,invoiceId).run();
        throw error;
      }
      return c.json({id:invoiceId,status,issuedAt});
    });
}
