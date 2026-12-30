import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../../types";
import { ulid } from "ulid";
import { BadRequestError, NotFoundError } from "@amal/errors";
import { validateInput, requireUlidParam } from "../../http";
import { accountsAuth } from "../accounts";
import { runOrganizationMutationWithAudit } from "./services/organization-audit.service";
import { requireOrganizationMembership, requireOrganizationRole } from "./access";
import { encryptOidcSecret, validateOidcIssuer } from "./services/oidc.service";
import { createOidcProviderSchema, enableOidcProviderSchema } from "./organizations.schemas";
import { registerOrganizationOidcAuthRoutes } from "./organizations-oidc-auth.routes";

export function registerOrganizationOidcRoutes(app: Hono<AppEnv>, base: string): void {
  app.get(base+"/:organizationId/oidc/providers", accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),
    validateInput(z.object({}).strict(),"none"), requireOrganizationMembership, async c => {
      const organizationId = requireUlidParam(c,"organizationId");
      const rows = await c.env.DB.prepare(`SELECT id,issuer,client_id,scopes,enabled,created_at,updated_at
        FROM organization_oidc_providers WHERE organization_id=? ORDER BY created_at`)
        .bind(organizationId).all();
      return c.json({items:rows.results});
    });

  app.post(base+"/:organizationId/oidc/providers", accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),
    validateInput(createOidcProviderSchema), requireOrganizationMembership,
    requireOrganizationRole("owner"), async c => {
      const organizationId = requireUlidParam(c,"organizationId");
      const input = c.get("validatedInput") as z.infer<typeof createOidcProviderSchema>;
      if (!c.env.OIDC_ENCRYPTION_KEY || !c.env.OIDC_CALLBACK_URL) {
        throw new BadRequestError("OIDC encryption key and callback URL must be configured before adding a provider");
      }
      const callback = new URL(c.env.OIDC_CALLBACK_URL);
      if (callback.protocol !== "https:" || callback.username || callback.password ||
          callback.pathname !== "/api/v1/organizations/oidc/callback" || callback.search || callback.hash) {
        throw new BadRequestError("OIDC callback URL must be HTTPS");
      }
      const id = ulid(), now = Date.now(), issuer = input.issuer;
      await validateOidcIssuer(issuer);
      const encryptedSecret = await encryptOidcSecret(input.clientSecret,c.env.OIDC_ENCRYPTION_KEY);
      await runOrganizationMutationWithAudit(c.env.DB,()=>[
        c.env.DB.prepare(`INSERT INTO organization_oidc_providers
          (id,organization_id,issuer,client_id,redirect_uri,scopes,enabled,created_by,created_at,updated_at,client_secret_ciphertext)
          VALUES(?,?,?,?,?,'openid email profile',0,?,?,?,?)`)
          .bind(id,organizationId,issuer,input.clientId,callback.toString(),c.get("auth").userId,now,now,encryptedSecret),
      ],{organizationId,actorUserId:c.get("auth").userId,action:"organization.oidc_provider.created",
        targetType:"oidc_provider",targetId:id,requestId:c.get("requestId"),occurredAt:now,
        payload:{issuer,clientId:input.clientId,enabled:false}});
      return c.json({id,issuer,clientId:input.clientId,enabled:false},201);
    });

  app.patch(base+"/:organizationId/oidc/providers/:providerId", accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),
    validateInput(enableOidcProviderSchema), requireOrganizationMembership,
    requireOrganizationRole("owner"), async c => {
      const organizationId = requireUlidParam(c,"organizationId");
      const providerId = requireUlidParam(c,"providerId");
      const {enabled} = c.get("validatedInput") as z.infer<typeof enableOidcProviderSchema>;
      const provider = await c.env.DB.prepare(`SELECT issuer,client_id,enabled,client_secret_ciphertext
        FROM organization_oidc_providers WHERE id=? AND organization_id=?`)
        .bind(providerId,organizationId).first<{issuer:string;client_id:string;enabled:number;client_secret_ciphertext:string|null}>();
      if (!provider) throw new NotFoundError("OIDC provider not found");
      if (enabled && (!provider.client_secret_ciphertext || !c.env.OIDC_ENCRYPTION_KEY || !c.env.OIDC_CALLBACK_URL)) {
        throw new BadRequestError("OIDC provider configuration is incomplete");
      }
      const updatedAt=Date.now();
      await runOrganizationMutationWithAudit(c.env.DB,()=>[
        c.env.DB.prepare("UPDATE organization_oidc_providers SET enabled=?,updated_at=? WHERE id=? AND organization_id=?")
          .bind(enabled?1:0,updatedAt,providerId,organizationId),
      ],{organizationId,actorUserId:c.get("auth").userId,action:"organization.oidc_provider.status_changed",
        targetType:"oidc_provider",targetId:providerId,requestId:c.get("requestId"),occurredAt:updatedAt,
        payload:{before:provider.enabled===1,after:enabled}});
      return c.json({id:providerId,enabled});
    });

  registerOrganizationOidcAuthRoutes(app, base);
}
