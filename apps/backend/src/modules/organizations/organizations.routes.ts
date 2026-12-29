import { Hono } from "hono";
import type { AppEnv } from "../../types";
import { registerOrganizationRootRoutes, registerOrganizationContextRoutes } from "./organizations-base.routes";
import { registerOrganizationMemberReadRoutes, registerOrganizationMemberWriteRoutes } from "./organizations-members.routes";
import { registerOrganizationOidcRoutes } from "./organizations-oidc.routes";
import { registerOrganizationAuditRoutes } from "./organizations-audit.routes";

export function registerOrganizationRoutes(app: Hono<AppEnv>): void {
  const base = "/api/v1/organizations";
  registerOrganizationRootRoutes(app, base);
  registerOrganizationMemberReadRoutes(app, base);
  registerOrganizationOidcRoutes(app, base);
  registerOrganizationMemberWriteRoutes(app, base);
  registerOrganizationContextRoutes(app, base);
  registerOrganizationAuditRoutes(app, base);
}
