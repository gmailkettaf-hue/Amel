import { ForbiddenError, NotFoundError, UnauthorizedError } from "@amal/errors";
import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../../types";

export type OrganizationRole = "owner" | "admin" | "manager" | "member" | "auditor";

export const requireOrganizationMembership: MiddlewareHandler<AppEnv> = async (c, next) => {
  const auth = c.get("auth");
  if (!auth?.userId) throw new UnauthorizedError();
  const organizationId = c.req.param("organizationId");
  if (!organizationId) throw new NotFoundError("Organization not found");
  const membership = await c.env.DB.prepare(`SELECT m.role, o.status
    FROM organization_memberships m
    JOIN organizations o ON o.id = m.organization_id
    WHERE m.organization_id = ? AND m.user_id = ? AND m.status = 'active'
    LIMIT 1`).bind(organizationId, auth.userId)
    .first<{ role: OrganizationRole; status: string }>();
  if (!membership || membership.status !== "active") throw new NotFoundError("Organization not found");
  c.set("organization", { id: organizationId, role: membership.role });
  await next();
};

export function requireOrganizationRole(...roles: OrganizationRole[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const membership = c.get("organization");
    if (!membership) throw new ForbiddenError("Organization membership is required");
    if (!roles.includes(membership.role)) throw new ForbiddenError("Organization role is not allowed");
    await next();
  };
}
