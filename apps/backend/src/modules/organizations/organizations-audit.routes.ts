import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../../types";
import { ConflictError } from "@amal/errors";
import { validateInput, requireUlidParam } from "../../http";
import { accountsAuth } from "../accounts";
import { verifyOrganizationAuditChain } from "./services/organization-audit.service";
import { requireOrganizationMembership, requireOrganizationRole } from "./access";
import { auditExportSchema } from "./organizations.schemas";

export function registerOrganizationAuditRoutes(app: Hono<AppEnv>, base: string): void {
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

  app.get(base+"/:organizationId/audit/export", accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),
    validateInput(auditExportSchema,"query"), requireOrganizationMembership,
    requireOrganizationRole("owner","admin","auditor"), async c => {
      const organizationId = requireUlidParam(c,"organizationId");
      const {afterSequence,limit} = c.get("validatedInput") as z.infer<typeof auditExportSchema>;
      const integrity = await verifyOrganizationAuditChain(c.env.DB,organizationId);
      if (!integrity.valid) {
        throw new ConflictError("Organization audit integrity verification failed; export is blocked");
      }
      const rows = await c.env.DB.prepare(`SELECT id,sequence,actor_user_id,action,target_type,target_id,
        request_id,occurred_at,payload_json,previous_hash,event_hash
        FROM organization_audit_events
        WHERE organization_id=? AND sequence>?
        ORDER BY sequence ASC LIMIT ?`)
        .bind(organizationId,afterSequence,limit).all();
      const items = rows.results.map(row => ({...row,payload:JSON.parse(String(row.payload_json))}));
      const last = items.at(-1) as {sequence:number}|undefined;
      return c.json({
        organizationId,
        integrity:{valid:integrity.valid,checked:integrity.checked},
        items,
        nextAfterSequence:items.length===limit && last ? last.sequence : null,
      });
    });

  app.get(base+"/:organizationId/audit/verify", accountsAuth.requireAuth(), accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"), validateInput(z.object({}).strict(), "none"), requireOrganizationMembership,
    requireOrganizationRole("owner","admin","auditor"), async c => {
      const organizationId = requireUlidParam(c,"organizationId");
      return c.json(await verifyOrganizationAuditChain(c.env.DB,organizationId));
    });
}
