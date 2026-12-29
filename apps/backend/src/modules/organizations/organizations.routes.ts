import { Hono } from "hono";
import { z } from "zod";
import { ulid } from "ulid";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "@amal/errors";
import { validateInput, requireUlidParam } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth } from "../accounts";
import { appendOrganizationAuditEvent, verifyOrganizationAuditChain } from "./services/organization-audit.service";
import { createOrganizationWithOwner } from "./services/organizations.service";
import { requireOrganizationMembership, requireOrganizationRole } from "./access";

const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$/),
}).strict();


const addMemberSchema = z.object({
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
  role: z.enum(["admin","manager","member","auditor"]),
}).strict();


const transferOwnershipSchema = z.object({
  targetUserId: z.string().regex(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/),
}).strict();

const updateMemberSchema = z.object({
  role: z.enum(["admin","manager","member","auditor"]).optional(),
  status: z.enum(["active","suspended"]).optional(),
}).strict().refine(value => value.role !== undefined || value.status !== undefined, {
  message: "At least one membership field must be supplied",
});

export function registerOrganizationRoutes(app: Hono<AppEnv>) {
  const base = "/api/v1/organizations";
  app.post(base, accountsAuth.requireAuth(), accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:create"),
    validateInput(createOrganizationSchema), async c => {
      const input = c.get("validatedInput") as z.infer<typeof createOrganizationSchema>;
      const id = ulid(), now = Date.now(), actor = c.get("auth").userId;
      try {
        await createOrganizationWithOwner(c.env.DB, {
          id, name:input.name, slug:input.slug, actorUserId:actor, now,
          requestId:c.req.header("CF-Ray") ?? null,
        });
      } catch (error) {
        if (/UNIQUE constraint failed: organizations\.slug/i.test(error instanceof Error ? error.message : String(error))) {
          throw new ConflictError("Organization slug is already in use");
        }
        throw error;
      }
      return c.json({ id, name:input.name, slug:input.slug, role:"owner" },201);
    });

  app.get(base, accountsAuth.requireAuth(), accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"), validateInput(z.object({}).strict(), "none"), async c => {
      const rows = await c.env.DB.prepare(`SELECT o.id,o.name,o.slug,o.status,m.role
        FROM organization_memberships m JOIN organizations o ON o.id=m.organization_id
        WHERE m.user_id=? AND m.status='active' AND o.status='active'
        ORDER BY o.name`).bind(c.get("auth").userId).all();
      return c.json({ items:rows.results });
    });



  app.get(base+"/:organizationId/members", accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),
    validateInput(z.object({}).strict(), "none"), requireOrganizationMembership, async c => {
      const organizationId = requireUlidParam(c,"organizationId");
      const rows = await c.env.DB.prepare(`SELECT m.user_id,m.role,m.status,m.created_at,u.display_name
        FROM organization_memberships m JOIN users u ON u.id=m.user_id
        WHERE m.organization_id=? ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,u.display_name`)
        .bind(organizationId).all();
      return c.json({ items:rows.results });
    });

  app.post(base+"/:organizationId/members", accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),
    validateInput(addMemberSchema), requireOrganizationMembership,
    requireOrganizationRole("owner","admin"), async c => {
      const organizationId = requireUlidParam(c,"organizationId");
      const input = c.get("validatedInput") as z.infer<typeof addMemberSchema>;
      const actor = c.get("auth").userId;
      const actorRole = c.get("organization").role;
      if (input.role === "admin" && actorRole !== "owner") {
        throw new ForbiddenError("Only an organization owner can assign the admin role");
      }
      const user = await c.env.DB.prepare(
        "SELECT id,status FROM users WHERE lower(email)=? LIMIT 1",
      ).bind(input.email).first<{id:string;status:string}>();
      if (!user || user.status !== "active") throw new NotFoundError("Active user account not found");
      const now = Date.now();
      try {
        await c.env.DB.prepare(`INSERT INTO organization_memberships
          (organization_id,user_id,role,status,invited_by,created_at,updated_at)
          VALUES(?,?,?,'active',?,?,?)`)
          .bind(organizationId,user.id,input.role,actor,now,now).run();
      } catch (error) {
        if (/UNIQUE constraint failed/i.test(error instanceof Error ? error.message : String(error))) {
          throw new ConflictError("User is already a member of this organization");
        }
        throw error;
      }
      try {
        await appendOrganizationAuditEvent(c.env.DB,{
          organizationId, actorUserId:actor, action:"organization.member.added",
          targetType:"membership", targetId:user.id, requestId:c.req.header("CF-Ray") ?? null,
          payload:{ role:input.role },
        });
      } catch (error) {
        await c.env.DB.prepare("DELETE FROM organization_memberships WHERE organization_id=? AND user_id=?")
          .bind(organizationId,user.id).run();
        throw error;
      }
      return c.json({ userId:user.id, email:input.email, role:input.role, status:"active" },201);
    });

  app.patch(base+"/:organizationId/members/:userId", accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),
    validateInput(updateMemberSchema), requireOrganizationMembership,
    requireOrganizationRole("owner","admin"), async c => {
      const organizationId = requireUlidParam(c,"organizationId");
      const targetUserId = requireUlidParam(c,"userId");
      const input = c.get("validatedInput") as z.infer<typeof updateMemberSchema>;
      const actor = c.get("auth").userId;
      const actorRole = c.get("organization").role;
      const current = await c.env.DB.prepare(`SELECT role,status FROM organization_memberships
        WHERE organization_id=? AND user_id=?`).bind(organizationId,targetUserId)
        .first<{role:string;status:string}>();
      if (!current) throw new NotFoundError("Organization member not found");
      if (current.role === "owner") throw new BadRequestError("Owner role changes require a dedicated ownership transfer");
      if (input.role === "admin" && actorRole !== "owner") {
        throw new ForbiddenError("Only an organization owner can assign the admin role");
      }
      if (actorRole === "admin" && current.role === "admin") {
        throw new ForbiddenError("Organization admins cannot modify another admin");
      }
      const nextRole = input.role ?? current.role;
      const nextStatus = input.status ?? current.status;
      await c.env.DB.prepare(`UPDATE organization_memberships SET role=?,status=?,updated_at=?
        WHERE organization_id=? AND user_id=?`)
        .bind(nextRole,nextStatus,Date.now(),organizationId,targetUserId).run();
      try {
        await appendOrganizationAuditEvent(c.env.DB,{
          organizationId, actorUserId:actor, action:"organization.member.updated",
          targetType:"membership", targetId:targetUserId, requestId:c.req.header("CF-Ray") ?? null,
          payload:{ before:{role:current.role,status:current.status}, after:{role:nextRole,status:nextStatus} },
        });
      } catch (error) {
        await c.env.DB.prepare("UPDATE organization_memberships SET role=?,status=? WHERE organization_id=? AND user_id=?")
          .bind(current.role,current.status,organizationId,targetUserId).run();
        throw error;
      }
      return c.json({ userId:targetUserId, role:nextRole, status:nextStatus });
    });

  app.delete(base+"/:organizationId/members/:userId", accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),
    requireOrganizationMembership, requireOrganizationRole("owner","admin"), async c => {
      const organizationId = requireUlidParam(c,"organizationId");
      const targetUserId = requireUlidParam(c,"userId");
      const actor = c.get("auth").userId;
      const actorRole = c.get("organization").role;
      const current = await c.env.DB.prepare(`SELECT role,status FROM organization_memberships
        WHERE organization_id=? AND user_id=?`).bind(organizationId,targetUserId)
        .first<{role:string;status:string}>();
      if (!current) throw new NotFoundError("Organization member not found");
      if (current.role === "owner") throw new BadRequestError("Organization ownership cannot be removed");
      if (actorRole === "admin" && current.role === "admin") {
        throw new ForbiddenError("Organization admins cannot remove another admin");
      }
      await c.env.DB.prepare("DELETE FROM organization_memberships WHERE organization_id=? AND user_id=?")
        .bind(organizationId,targetUserId).run();
      try {
        await appendOrganizationAuditEvent(c.env.DB,{
          organizationId, actorUserId:actor, action:"organization.member.removed",
          targetType:"membership", targetId:targetUserId, requestId:c.req.header("CF-Ray") ?? null,
          payload:{ role:current.role, status:current.status },
        });
      } catch (error) {
        await c.env.DB.prepare(`INSERT INTO organization_memberships
          (organization_id,user_id,role,status,created_at,updated_at) VALUES(?,?,?,?,?,?)`)
          .bind(organizationId,targetUserId,current.role,current.status,Date.now(),Date.now()).run();
        throw error;
      }
      return c.body(null,204);
    });

  app.get(base+"/:organizationId/context", accountsAuth.requireAuth(), accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"), validateInput(z.object({}).strict(), "none"), requireOrganizationMembership, async c => {
    const organization = c.get("organization");
    return c.json({ organizationId:organization.id, role:organization.role });
  });


  app.post(base+"/:organizationId/transfer-ownership", accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),
    validateInput(transferOwnershipSchema), requireOrganizationMembership,
    requireOrganizationRole("owner"), async c => {
      const organizationId = requireUlidParam(c,"organizationId");
      const { targetUserId } = c.get("validatedInput") as z.infer<typeof transferOwnershipSchema>;
      const actor = c.get("auth").userId;
      if (targetUserId === actor) throw new BadRequestError("The current owner already owns this organization");
      const target = await c.env.DB.prepare(`SELECT role,status FROM organization_memberships
        WHERE organization_id=? AND user_id=?`).bind(organizationId,targetUserId)
        .first<{role:string;status:string}>();
      if (!target || target.status !== "active") throw new NotFoundError("Active organization member not found");
      if (target.role === "owner") throw new ConflictError("Target user is already an owner");
      const now = Date.now();
      await c.env.DB.batch([
        c.env.DB.prepare("UPDATE organization_memberships SET role='admin',updated_at=? WHERE organization_id=? AND user_id=? AND role='owner'")
          .bind(now,organizationId,actor),
        c.env.DB.prepare("UPDATE organization_memberships SET role='owner',updated_at=? WHERE organization_id=? AND user_id=? AND status='active'")
          .bind(now,organizationId,targetUserId),
      ]);
      try {
        await appendOrganizationAuditEvent(c.env.DB,{
          organizationId, actorUserId:actor, action:"organization.owner.transferred",
          targetType:"membership", targetId:targetUserId, requestId:c.req.header("CF-Ray") ?? null,
          payload:{ previousOwnerId:actor, newOwnerId:targetUserId },
        });
      } catch (error) {
        await c.env.DB.batch([
          c.env.DB.prepare("UPDATE organization_memberships SET role='owner',updated_at=? WHERE organization_id=? AND user_id=?")
            .bind(Date.now(),organizationId,actor),
          c.env.DB.prepare("UPDATE organization_memberships SET role=?,updated_at=? WHERE organization_id=? AND user_id=?")
            .bind(target.role,Date.now(),organizationId,targetUserId),
        ]);
        throw error;
      }
      return c.json({ organizationId, previousOwnerId:actor, ownerId:targetUserId });
    });

  app.get(base+"/:organizationId/audit", accountsAuth.requireAuth(), accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"), validateInput(z.object({}).strict(), "none"), requireOrganizationMembership,
    requireOrganizationRole("owner","admin","auditor"), async c => {
      const organizationId = requireUlidParam(c,"organizationId");
      const rows = await c.env.DB.prepare(`SELECT id,sequence,actor_user_id,action,target_type,target_id,
        request_id,occurred_at,payload_json,previous_hash,event_hash
        FROM organization_audit_events WHERE organization_id=? ORDER BY sequence DESC LIMIT 200`)
        .bind(organizationId).all();
      return c.json({ items:rows.results.map(row => ({...row,payload:JSON.parse(String(row.payload_json))})) });
    });

  app.get(base+"/:organizationId/audit/verify", accountsAuth.requireAuth(), accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"), validateInput(z.object({}).strict(), "none"), requireOrganizationMembership,
    requireOrganizationRole("owner","admin","auditor"), async c => {
      const organizationId = requireUlidParam(c,"organizationId");
      return c.json(await verifyOrganizationAuditChain(c.env.DB,organizationId));
    });
}
