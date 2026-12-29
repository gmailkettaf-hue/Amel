import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../../types";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "@amal/errors";
import { validateInput, requireUlidParam } from "../../http";
import { accountsAuth, findActiveAccountByEmail, listAccountSummaries } from "../accounts";
import { runOrganizationMutationWithAudit } from "./services/organization-audit.service";
import { requireOrganizationMembership, requireOrganizationRole } from "./access";
import { addMemberSchema, updateMemberSchema } from "./organizations.schemas";

export function registerOrganizationMemberReadRoutes(app: Hono<AppEnv>, base: string): void {
  app.get(base+"/:organizationId/members", accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),
    validateInput(z.object({}).strict(), "none"), requireOrganizationMembership, async c => {
      const organizationId = requireUlidParam(c,"organizationId");
      const rows = await c.env.DB.prepare(`SELECT user_id,role,status,created_at
        FROM organization_memberships
        WHERE organization_id=? ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,created_at LIMIT 200`)
        .bind(organizationId).all<{user_id:string;role:string;status:string;created_at:number}>();
      const accounts = await listAccountSummaries(c.env.DB,rows.results.map(row=>row.user_id));
      const accountById = new Map(accounts.map(account=>[account.id,account]));
      return c.json({ items:rows.results.map(row=>({
        user_id:row.user_id,role:row.role,status:row.status,created_at:row.created_at,
        display_name:accountById.get(row.user_id)?.display_name ?? "Unknown account",
      })) });
    });
}

export function registerOrganizationMemberWriteRoutes(app: Hono<AppEnv>, base: string): void {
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
      const user = await findActiveAccountByEmail(c.env.DB,input.email);
      if (!user) throw new NotFoundError("Active user account not found");
      const now = Date.now();
      try {
        await runOrganizationMutationWithAudit(c.env.DB,()=>[
          c.env.DB.prepare(`INSERT INTO organization_memberships
            (organization_id,user_id,role,status,invited_by,created_at,updated_at)
            VALUES(?,?,?,'active',?,?,?)`)
            .bind(organizationId,user.id,input.role,actor,now,now),
        ],{organizationId,actorUserId:actor,action:"organization.member.added",
          targetType:"membership",targetId:user.id,requestId:c.get("requestId"),occurredAt:now,
          payload:{role:input.role}});
      } catch (error) {
        if (/UNIQUE constraint failed/i.test(error instanceof Error ? error.message : String(error))) {
          throw new ConflictError("User is already a member of this organization");
        }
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
      const updatedAt=Date.now();
      await runOrganizationMutationWithAudit(c.env.DB,()=>[
        c.env.DB.prepare(`UPDATE organization_memberships SET role=?,status=?,updated_at=?
          WHERE organization_id=? AND user_id=?`)
          .bind(nextRole,nextStatus,updatedAt,organizationId,targetUserId),
      ],{organizationId,actorUserId:actor,action:"organization.member.updated",
        targetType:"membership",targetId:targetUserId,requestId:c.get("requestId"),occurredAt:updatedAt,
        payload:{before:{role:current.role,status:current.status},after:{role:nextRole,status:nextStatus}}});
      return c.json({ userId:targetUserId, role:nextRole, status:nextStatus });
    });

  app.delete(base+"/:organizationId/members/:userId", accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),
    validateInput(z.object({}).strict(),"none"), requireOrganizationMembership, requireOrganizationRole("owner","admin"), async c => {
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
      await runOrganizationMutationWithAudit(c.env.DB,()=>[
        c.env.DB.prepare("DELETE FROM organization_memberships WHERE organization_id=? AND user_id=?")
          .bind(organizationId,targetUserId),
      ],{organizationId,actorUserId:actor,action:"organization.member.removed",
        targetType:"membership",targetId:targetUserId,requestId:c.get("requestId"),occurredAt:Date.now(),
        payload:{role:current.role,status:current.status}});
      return c.body(null,204);
    });
}
