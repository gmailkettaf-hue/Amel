import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { ulid } from "ulid";
import { appendOrganizationAuditEvent, verifyOrganizationAuditChain } from "../services/organization-audit.service";

async function seedOrganization() {
  const userId = ulid();
  const organizationId = ulid();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO users(id,phone_legacy,phone,email,display_name,status,created_at,updated_at)
      VALUES(?, ?, NULL, ?, ?, 'active', ?, ?)`)
      .bind(userId, `enterprise-test:${userId}`, `${userId}@example.invalid`, "Enterprise test", now, now),
    env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'customer',?)").bind(userId,now),
    env.DB.prepare("INSERT INTO organizations(id,slug,name,created_by,created_at,updated_at) VALUES(?,?,?, ?,?,?)")
      .bind(organizationId, `org-${organizationId.toLowerCase()}`, "Test Organization", userId, now, now),
    env.DB.prepare(`INSERT INTO organization_memberships(organization_id,user_id,role,status,created_at,updated_at)
      VALUES(?,?,'owner','active',?,?)`).bind(organizationId,userId,now,now),
  ]);
  return { userId, organizationId };
}

describe("organization audit chain", () => {
  it("appends sequential hash-linked events and verifies the chain", async () => {
    const { userId, organizationId } = await seedOrganization();
    const first = await appendOrganizationAuditEvent(env.DB, {
      organizationId, actorUserId:userId, action:"organization.created",
      targetType:"organization", targetId:organizationId, payload:{ name:"Test Organization", slug:"test" },
    });
    const second = await appendOrganizationAuditEvent(env.DB, {
      organizationId, actorUserId:userId, action:"membership.role.updated",
      targetType:"membership", targetId:userId, payload:{ before:"member", after:"admin" },
    });
    expect(first.sequence).toBe(1);
    expect(second.sequence).toBe(2);
    expect(second.hash).not.toBe(first.hash);
    expect(await verifyOrganizationAuditChain(env.DB,organizationId)).toEqual({
      valid:true, checked:2, reason:null,
    });
  });

  it("rejects updates and deletes to existing audit events", async () => {
    const { userId, organizationId } = await seedOrganization();
    const event = await appendOrganizationAuditEvent(env.DB, {
      organizationId, actorUserId:userId, action:"test.event",
      targetType:"test", targetId:null, payload:{ ok:true },
    });
    await expect(env.DB.prepare("UPDATE organization_audit_events SET action='forged' WHERE id=?")
      .bind(event.id).run()).rejects.toThrow(/append-only/i);
    await expect(env.DB.prepare("DELETE FROM organization_audit_events WHERE id=?")
      .bind(event.id).run()).rejects.toThrow(/append-only/i);
    await expect(env.DB.prepare("UPDATE organization_audit_heads SET sequence=99,last_hash='forged' WHERE organization_id=?")
      .bind(organizationId).run()).rejects.toThrow(/audit head can only advance/i);
    await expect(env.DB.prepare("INSERT INTO organization_audit_events (id,organization_id,sequence,actor_user_id,action,target_type,occurred_at,payload_json,previous_hash,event_hash) VALUES(?,?,99,?,'forged','test',?,'{}','GENESIS','forged')")
      .bind(ulid(),organizationId,userId,Date.now()).run()).rejects.toThrow(/sequence conflict/i);
  });


  it("serializes concurrent appends without gaps or duplicate sequence numbers", async () => {
    const { userId, organizationId } = await seedOrganization();
    const events = await Promise.all(Array.from({ length: 12 }, (_, index) =>
      appendOrganizationAuditEvent(env.DB, {
        organizationId, actorUserId:userId, action:"concurrency.test",
        targetType:"test", targetId:String(index), payload:{ index },
      }),
    ));
    expect(new Set(events.map(event => event.sequence)).size).toBe(12);
    expect(events.map(event => event.sequence).sort((a,b)=>a-b)).toEqual(
      Array.from({length:12},(_,index)=>index+1),
    );
    expect(await verifyOrganizationAuditChain(env.DB,organizationId)).toEqual({
      valid:true, checked:12, reason:null,
    });
  });

  it("keeps organization memberships isolated by organization id", async () => {
    const first = await seedOrganization();
    const second = await seedOrganization();
    const membership = await env.DB.prepare(`SELECT role FROM organization_memberships
      WHERE organization_id=? AND user_id=?`).bind(second.organizationId,first.userId)
      .first<{role:string}>();
    expect(membership).toBeNull();
  });
});
