import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../../types";
import { ulid } from "ulid";
import { BadRequestError, ConflictError, NotFoundError } from "@amal/errors";
import { validateInput, requireUlidParam } from "../../http";
import { accountsAuth } from "../accounts";
import { createOrganizationWithOwner, transferOrganizationOwnership } from "./services/organizations.service";
import { requireOrganizationMembership, requireOrganizationRole } from "./access";
import { createOrganizationSchema, transferOwnershipSchema } from "./organizations.schemas";

export function registerOrganizationRootRoutes(app: Hono<AppEnv>, base: string): void {
  app.post(base, accountsAuth.requireAuth(), accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:create"),
    validateInput(createOrganizationSchema), async c => {
      const input = c.get("validatedInput") as z.infer<typeof createOrganizationSchema>;
      const id = ulid(), now = Date.now(), actor = c.get("auth").userId;
      try {
        await createOrganizationWithOwner(c.env.DB, {
          id, name:input.name, slug:input.slug, actorUserId:actor, now,
          requestId:c.get("requestId"),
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
}

export function registerOrganizationContextRoutes(app: Hono<AppEnv>, base: string): void {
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
      await transferOrganizationOwnership(c.env.DB, {
        organizationId,
        previousOwnerId: actor,
        newOwnerId: targetUserId,
        previousTargetRole: target.role,
        requestId: c.get("requestId"),
      });
      return c.json({ organizationId, previousOwnerId:actor, ownerId:targetUserId });
    });
}
