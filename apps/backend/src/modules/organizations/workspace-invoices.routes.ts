import { Hono } from "hono";
import { z } from "zod";
import { BadRequestError, ConflictError, NotFoundError } from "@amal/errors";
import { ulid } from "ulid";
import { requireUlidParam, validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth } from "../accounts";
import { runOrganizationMutationWithAudit } from "./services/organization-audit.service";
import { organizationInvoiceStatements } from "./services/invoices.service";
import { requireOrganizationMembership, requireOrganizationRole } from "./access";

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

export function registerOrganizationInvoiceRoutes(app: Hono<AppEnv>): void {
  const base = "/api/v1/organizations/:organizationId";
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
        const exactProduct=BigInt(line.quantityMilli)*BigInt(line.unitPriceMinor);
        const exactLineTotal=(exactProduct+500n)/1000n;
        if(exactLineTotal>10_000_000_000_000n)throw new BadRequestError("Invoice line amount exceeds the supported limit");
        return {id:ulid(),...line,lineTotal:Number(exactLineTotal)};
      });
      const subtotalExact=lines.reduce((sum,line)=>sum+BigInt(line.lineTotal),0n);
      const taxExact=(subtotalExact*BigInt(input.taxBasisPoints)+5000n)/10000n;
      const totalExact=subtotalExact+taxExact;
      if(totalExact>100_000_000_000_000n||totalExact>BigInt(Number.MAX_SAFE_INTEGER)){
        throw new BadRequestError("Invoice total exceeds the supported limit");
      }
      const subtotal=Number(subtotalExact),tax=Number(taxExact),total=Number(totalExact);
      await runOrganizationMutationWithAudit(c.env.DB,()=>organizationInvoiceStatements(c.env.DB,{
        id, organizationId, invoiceNumber, currency:input.currency, subtotal,
        taxBasisPoints:input.taxBasisPoints, tax, total, dueAt:input.dueAt??null,
        createdBy:actor, now, lines,
      }),{organizationId,actorUserId:actor,action:"organization.invoice.created",
        targetType:"invoice",targetId:id,requestId:c.get("requestId"),occurredAt:now,
        payload:{invoiceNumber,currency:input.currency,subtotalMinor:subtotal,taxMinor:tax,totalMinor:total,lineCount:lines.length}});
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
      await runOrganizationMutationWithAudit(c.env.DB,()=>[
        c.env.DB.prepare("UPDATE organization_invoices SET status=?,issued_at=?,updated_at=? WHERE organization_id=? AND id=?")
          .bind(status,issuedAt,now,organizationId,invoiceId),
      ],{organizationId,actorUserId:actor,action:"organization.invoice.status_changed",
        targetType:"invoice",targetId:invoiceId,requestId:c.get("requestId"),occurredAt:now,
        payload:{before:current.status,after:status}});
      return c.json({id:invoiceId,status,issuedAt});
    });
}
