import { Hono } from "hono";
import { z } from "zod";
import { ulid } from "ulid";
import { ConflictError } from "@amal/errors";
import { validateInput, requireUlidParam } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth } from "../accounts";
import { verifyOrganizationAuditChain } from "./services/organization-audit.service";
import { createOrganizationWithOwner } from "./services/organizations.service";
import { requireOrganizationMembership, requireOrganizationRole } from "./access";

const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$/),
}).strict();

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

  app.get(base+"/:organizationId/context", accountsAuth.requireAuth(), accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"), validateInput(z.object({}).strict(), "none"), requireOrganizationMembership, async c => {
    const organization = c.get("organization");
    return c.json({ organizationId:organization.id, role:organization.role });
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
