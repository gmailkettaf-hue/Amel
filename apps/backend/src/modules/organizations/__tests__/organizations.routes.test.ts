import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { ulid } from "ulid";
import type { Env } from "../../../types";
import { app } from "../../../index";
import { signAccessToken } from "../../accounts";

const workerEnv: Env = {
  DB: env.DB,
  APP_ENV: "test",
  JWT_SECRET: "organization-route-test-secret-32-characters",
  AUTH_PEPPER: "organization-route-test-pepper-32-characters",
  CORS_ALLOWED_ORIGINS: "https://amal-core.pages.dev",
};

async function createActor(displayName: string) {
  const id = ulid(), now = Date.now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO users(id,phone,email,display_name,status,created_at,updated_at) VALUES(?,NULL,?,?, 'active',?,?)")
      .bind(id, `${id}@example.invalid`, displayName, now, now),
    env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'customer',?)").bind(id,now),
  ]);
  const token = await signAccessToken(id,["customer"],workerEnv.JWT_SECRET,now);
  return { id, token:token.token };
}

function request(path: string, method: string, token: string, body?: unknown, requestId?: string) {
  return app.request(path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type":"application/json",
      "CF-Connecting-IP":"198.51.100.40",
      ...(requestId ? { "X-Request-Id":requestId } : {}),
    },
    ...(body === undefined ? {} : { body:JSON.stringify(body) }),
  }, workerEnv);
}

describe("Organization tenancy routes", () => {
  it("enforces membership isolation and audits member administration and ownership transfer", async () => {
    const owner = await createActor("Org owner");
    const member = await createActor("Org member");
    const outsider = await createActor("Unrelated user");

    const created = await request("/api/v1/organizations","POST",owner.token,{
      name:"Isolation test organization",
      slug:`org-${owner.id.toLowerCase()}`,
    });
    expect(created.status).toBe(201);
    const organization = await created.json() as {id:string;role:string};
    expect(organization.role).toBe("owner");

    const added = await request(`/api/v1/organizations/${organization.id}/members`,"POST",owner.token,{
      email:`${member.id}@EXAMPLE.INVALID`, role:"member",
    });
    expect(added.status).toBe(201);
    const memberList = await request(`/api/v1/organizations/${organization.id}/members`,"GET",owner.token);
    expect(memberList.status).toBe(200);
    const listedMembers = await memberList.json() as {items:Array<{user_id:string;display_name:string;role:string;status:string}>};
    expect(listedMembers.items).toEqual(expect.arrayContaining([expect.objectContaining({
      user_id:member.id,display_name:"Org member",role:"member",status:"active",
    })]));
    expect(listedMembers.items).toHaveLength(2);

    const outsiderContext = await request(`/api/v1/organizations/${organization.id}/context`,"GET",outsider.token);
    expect(outsiderContext.status).toBe(404);

    const update = await request(`/api/v1/organizations/${organization.id}/members/${member.id}`,"PATCH",owner.token,{
      role:"manager",
    });
    expect(update.status).toBe(200);
    const transfer = await request(`/api/v1/organizations/${organization.id}/transfer-ownership`,"POST",owner.token,{
      targetUserId:member.id,
    });
    expect(transfer.status).toBe(200);

    const oldOwnerContext = await request(`/api/v1/organizations/${organization.id}/context`,"GET",owner.token);
    const newOwnerContext = await request(`/api/v1/organizations/${organization.id}/context`,"GET",member.token);
    expect(oldOwnerContext.status).toBe(200);
    expect(newOwnerContext.status).toBe(200);
    expect((await newOwnerContext.json() as {role:string}).role).toBe("owner");

    const verified = await request(`/api/v1/organizations/${organization.id}/audit/verify`,"GET",member.token);
    expect(verified.status).toBe(200);
    expect(await verified.json()).toMatchObject({valid:true,checked:4,reason:null});
  }, 20_000);


  it("isolates work orders and invoices between two organizations", async () => {
    const actor = await createActor("Multi-tenant workspace owner");
    const createOrg = async (name:string,slug:string) => {
      const response = await request("/api/v1/organizations","POST",actor.token,{name,slug});
      expect(response.status).toBe(201);
      return await response.json() as {id:string};
    };
    const first = await createOrg("Workspace tenant one",`tenant-one-${actor.id.toLowerCase()}`);
    const second = await createOrg("Workspace tenant two",`tenant-two-${actor.id.toLowerCase()}`);

    const workOrderResponse = await request(`/api/v1/organizations/${first.id}/work-orders`,"POST",actor.token,{
      title:"Repair office entrance",description:"Tenant one only",priority:"high",
    });
    expect(workOrderResponse.status).toBe(201);
    const workOrder = await workOrderResponse.json() as {id:string;reference:string};

    const tenantTwoOrders = await request(`/api/v1/organizations/${second.id}/work-orders`,"GET",actor.token);
    expect(tenantTwoOrders.status).toBe(200);
    expect(await tenantTwoOrders.json()).toMatchObject({items:[]});

    const crossTenantUpdate = await request(`/api/v1/organizations/${second.id}/work-orders/${workOrder.id}`,"PATCH",actor.token,{
      status:"completed",
    });
    expect(crossTenantUpdate.status).toBe(404);

    const invoiceResponse = await request(`/api/v1/organizations/${first.id}/invoices`,"POST",actor.token,{
      currency:"DZD",taxBasisPoints:1000,
      lines:[{description:"Maintenance service",quantityMilli:1500,unitPriceMinor:2000}],
    });
    expect(invoiceResponse.status).toBe(201);
    const invoice = await invoiceResponse.json() as {id:string;subtotalMinor:number;taxMinor:number;totalMinor:number};
    expect(invoice).toMatchObject({subtotalMinor:3000,taxMinor:300,totalMinor:3300});

    const precisionInvoiceResponse = await request(`/api/v1/organizations/${first.id}/invoices`,"POST",actor.token,{
      currency:"DZD",taxBasisPoints:0,
      lines:[{description:"Precision boundary",quantityMilli:9007200,unitPriceMinor:999999999}],
    });
    expect(precisionInvoiceResponse.status).toBe(201);
    const precisionInvoice = await precisionInvoiceResponse.json() as {subtotalMinor:number};
    expect(precisionInvoice.subtotalMinor).toBe(9007199990993);

    const crossTenantInvoice = await request(`/api/v1/organizations/${second.id}/invoices/${invoice.id}`,"GET",actor.token);
    expect(crossTenantInvoice.status).toBe(404);
    const secondTenantInvoices = await request(`/api/v1/organizations/${second.id}/invoices`,"GET",actor.token);
    expect(secondTenantInvoices.status).toBe(200);
    expect(await secondTenantInvoices.json()).toMatchObject({items:[]});

    const outsider = await createActor("Workspace data outsider");
    const outsiderWorkOrders = await request(`/api/v1/organizations/${first.id}/work-orders`,"GET",outsider.token);
    const outsiderCreateWorkOrder = await request(`/api/v1/organizations/${first.id}/work-orders`,"POST",outsider.token,{title:"Unauthorized task"});
    const outsiderInvoiceList = await request(`/api/v1/organizations/${first.id}/invoices`,"GET",outsider.token);
    const outsiderInvoiceDetail = await request(`/api/v1/organizations/${first.id}/invoices/${invoice.id}`,"GET",outsider.token);
    expect([outsiderWorkOrders.status,outsiderCreateWorkOrder.status,outsiderInvoiceList.status,outsiderInvoiceDetail.status])
      .toEqual([404,404,404,404]);

    const issued = await request(`/api/v1/organizations/${first.id}/invoices/${invoice.id}/status`,"PATCH",actor.token,{status:"issued"});
    expect(issued.status).toBe(200);
    const invoiceLine = await env.DB.prepare("SELECT id FROM organization_invoice_lines WHERE organization_id=? AND invoice_id=?")
      .bind(first.id,invoice.id).first<{id:string}>();
    expect(invoiceLine?.id).toBeTruthy();
    await expect(env.DB.prepare("UPDATE organization_invoice_lines SET description='tampered' WHERE id=?")
      .bind(invoiceLine!.id).run()).rejects.toThrow(/immutable/i);
    const invalidTransition = await request(`/api/v1/organizations/${first.id}/invoices/${invoice.id}/status`,"PATCH",actor.token,{status:"issued"});
    expect(invalidTransition.status).toBe(409);
    const voided = await request(`/api/v1/organizations/${first.id}/invoices/${invoice.id}/status`,"PATCH",actor.token,{status:"void"});
    expect(voided.status).toBe(200);
    await expect(env.DB.prepare("DELETE FROM organization_invoice_lines WHERE id=?")
      .bind(invoiceLine!.id).run()).rejects.toThrow(/immutable/i);
  }, 20_000);

  it("blocks cross-organization access to nested work-order comments", async () => {
    const actor = await createActor("Comment isolation owner");
    const createOrg = async (name:string,slug:string) => {
      const response = await request("/api/v1/organizations","POST",actor.token,{name,slug});
      expect(response.status).toBe(201);
      return await response.json() as {id:string};
    };
    const first = await createOrg("Comment tenant one",`comment-one-${actor.id.toLowerCase()}`);
    const second = await createOrg("Comment tenant two",`comment-two-${actor.id.toLowerCase()}`);
    const created = await request(`/api/v1/organizations/${first.id}/work-orders`,"POST",actor.token,{
      title:"Tenant one confidential task",description:"Private to tenant one",
    });
    expect(created.status).toBe(201);
    const workOrder = await created.json() as {id:string};
    const comment = await request(`/api/v1/organizations/${first.id}/work-orders/${workOrder.id}/comments`,"POST",actor.token,{
      body:"Tenant one private note",
    });
    expect(comment.status).toBe(201);

    const listFromOtherTenant = await request(`/api/v1/organizations/${second.id}/work-orders/${workOrder.id}/comments`,"GET",actor.token);
    expect(listFromOtherTenant.status).toBe(404);
    const createInOtherTenant = await request(`/api/v1/organizations/${second.id}/work-orders/${workOrder.id}/comments`,"POST",actor.token,{
      body:"Attempted cross-tenant comment",
    });
    expect(createInOtherTenant.status).toBe(404);

    const outsider = await createActor("Comment tenant outsider");
    const outsiderList = await request(`/api/v1/organizations/${first.id}/work-orders/${workOrder.id}/comments`,"GET",outsider.token);
    const outsiderCreate = await request(`/api/v1/organizations/${first.id}/work-orders/${workOrder.id}/comments`,"POST",outsider.token,{
      body:"Unauthorized private note",
    });
    expect(outsiderList.status).toBe(404);
    expect(outsiderCreate.status).toBe(404);
  },20_000);

  it("keeps organization auditors read-only for work-order comments", async () => {
    const owner = await createActor("Auditor policy owner");
    const auditor = await createActor("Read-only auditor");
    const created = await request("/api/v1/organizations","POST",owner.token,{
      name:"Auditor policy organization",slug:`auditor-policy-${owner.id.toLowerCase()}`,
    });
    expect(created.status).toBe(201);
    const organization = await created.json() as {id:string};
    const now = Date.now();
    await env.DB.prepare(`
      INSERT INTO organization_memberships(organization_id,user_id,role,status,invited_by,created_at,updated_at)
      VALUES(?,?,'auditor','active',?,?,?)
    `).bind(organization.id,auditor.id,owner.id,now,now).run();

    const workOrderResponse = await request(`/api/v1/organizations/${organization.id}/work-orders`,"POST",owner.token,{
      title:"Read-only audit task",
    });
    expect(workOrderResponse.status).toBe(201);
    const workOrder = await workOrderResponse.json() as {id:string};
    const denied = await request(
      `/api/v1/organizations/${organization.id}/work-orders/${workOrder.id}/comments`,
      "POST",auditor.token,{body:"Auditor must not write"},
    );
    expect(denied.status).toBe(403);
    const comments = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM organization_work_order_comments WHERE organization_id=? AND work_order_id=?",
    ).bind(organization.id,workOrder.id).first<{count:number}>();
    expect(comments?.count).toBe(0);
  },20_000);

  it("exports organization audit events only after verifying the complete hash chain", async () => {
    const owner = await createActor("Audit export owner");
    const outsider = await createActor("Audit export outsider");
    const created = await request("/api/v1/organizations","POST",owner.token,{
      name:"Audit export organization",slug:`audit-export-${owner.id.toLowerCase()}`,
    });
    expect(created.status).toBe(201);
    const organization = await created.json() as {id:string};
    const task = await request(`/api/v1/organizations/${organization.id}/work-orders`,"POST",owner.token,{
      title:"Audited export task",
    });
    expect(task.status).toBe(201);

    const firstPage = await request(`/api/v1/organizations/${organization.id}/audit/export?limit=1`,"GET",owner.token);
    expect(firstPage.status).toBe(200);
    const first = await firstPage.json() as {integrity:{valid:boolean;checked:number};items:Array<{sequence:number;payload:unknown}>;nextAfterSequence:number|null};
    expect(first.integrity.valid).toBe(true);
    expect(first.integrity.checked).toBeGreaterThanOrEqual(2);
    expect(first.items).toHaveLength(1);
    expect(first.items[0].sequence).toBe(1);
    expect(first.nextAfterSequence).toBe(1);

    const secondPage = await request(`/api/v1/organizations/${organization.id}/audit/export?afterSequence=1&limit=10`,"GET",owner.token);
    expect(secondPage.status).toBe(200);
    const second = await secondPage.json() as {items:Array<{sequence:number}>;nextAfterSequence:number|null};
    expect(second.items[0].sequence).toBe(2);
    expect(second.nextAfterSequence).toBeNull();

    const denied = await request(`/api/v1/organizations/${organization.id}/audit/export`,"GET",outsider.token);
    expect(denied.status).toBe(404);
  },20_000);

  it("validates and audits organization member removal", async () => {
    const owner = await createActor("Removal owner");
    const member = await createActor("Removal member");
    const created = await request("/api/v1/organizations","POST",owner.token,{
      name:"Member removal organization",slug:`remove-${owner.id.toLowerCase()}`,
    });
    expect(created.status).toBe(201);
    const organization = await created.json() as {id:string};
    const added = await request(`/api/v1/organizations/${organization.id}/members`,"POST",owner.token,{
      email:`${member.id}@example.invalid`,role:"member",
    });
    expect(added.status).toBe(201);
    const removed = await request(`/api/v1/organizations/${organization.id}/members/${member.id}`,"DELETE",owner.token);
    expect(removed.status).toBe(204);
    const denied = await request(`/api/v1/organizations/${organization.id}/context`,"GET",member.token);
    expect(denied.status).toBe(404);
    const audit = await request(`/api/v1/organizations/${organization.id}/audit/verify`,"GET",owner.token);
    expect(audit.status).toBe(200);
    expect(await audit.json()).toMatchObject({valid:true,checked:3,reason:null});
  }, 20_000);

  it("does not let a regular member assign organization administrator privileges", async () => {
    const owner = await createActor("Permission owner");
    const member = await createActor("Permission member");
    const target = await createActor("Permission target");
    const created = await request("/api/v1/organizations","POST",owner.token,{
      name:"Role boundary organization", slug:`role-${owner.id.toLowerCase()}`,
    });
    const organization = await created.json() as {id:string};
    await request(`/api/v1/organizations/${organization.id}/members`,"POST",owner.token,{
      email:`${member.id}@example.invalid`,role:"member",
    });
    const response = await request(`/api/v1/organizations/${organization.id}/members`,"POST",member.token,{
      email:`${target.id}@example.invalid`,role:"admin",
    });
    expect(response.status).toBe(403);
  }, 20_000);

  it("stores the application request id in organization audit events", async () => {
    const owner = await createActor("Correlation owner");
    const createRequestId = ulid();
    const workOrderRequestId = ulid();
    const created = await request("/api/v1/organizations","POST",owner.token,{
      name:"Correlation audit organization",
      slug:`correlation-${owner.id.toLowerCase()}`,
    },createRequestId);
    expect(created.status).toBe(201);
    const organization = await created.json() as {id:string};
    const workOrder = await request(`/api/v1/organizations/${organization.id}/work-orders`,"POST",owner.token,{
      title:"Correlation test work order",
    },workOrderRequestId);
    expect(workOrder.status).toBe(201);
    const audit = await request(`/api/v1/organizations/${organization.id}/audit`,"GET",owner.token);
    expect(audit.status).toBe(200);
    const items = (await audit.json() as {items:Array<{action:string;request_id:string|null}>}).items;
    expect(items).toEqual(expect.arrayContaining([
      expect.objectContaining({action:"organization.created",request_id:createRequestId}),
      expect.objectContaining({action:"organization.work_order.created",request_id:workOrderRequestId}),
    ]));
  },20_000);

});
