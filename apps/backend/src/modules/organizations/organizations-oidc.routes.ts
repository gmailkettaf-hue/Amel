import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../../types";
import { ulid } from "ulid";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, TooManyRequestsError, UnauthorizedError } from "@amal/errors";
import { validateInput, requireUlidParam } from "../../http";
import { accountsAuth, createOpaqueToken, getAccountById, hashOpaqueToken, prepareAuthHandoffCode } from "../accounts";
import { runOrganizationMutationWithAudit } from "./services/organization-audit.service";
import { requireOrganizationMembership, requireOrganizationRole } from "./access";
import { createOidcAuthorization, decryptOidcSecret, encryptOidcSecret, exchangeAndVerifyOidcCode, validateOidcIssuer, type OidcProviderRecord } from "./services/oidc.service";
import { createOidcProviderSchema, enableOidcProviderSchema } from "./organizations.schemas";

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

  app.post(base+"/:organizationId/oidc/:providerId/link", accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer","artisan","admin","super_admin"]),
    accountsAuth.requirePermission("organizations:access"),
    validateInput(z.object({}).strict(),"none"), requireOrganizationMembership, async c => {
      const organizationId = requireUlidParam(c,"organizationId");
      const providerId = requireUlidParam(c,"providerId");
      if (!c.env.OIDC_ENCRYPTION_KEY) throw new BadRequestError("OIDC encryption key is not configured");
      const provider = await c.env.DB.prepare(`SELECT * FROM organization_oidc_providers
        WHERE id=? AND organization_id=? AND enabled=1`)
        .bind(providerId,organizationId).first<OidcProviderRecord>();
      if (!provider) throw new NotFoundError("Enabled OIDC provider not found");
      const authorization = await createOidcAuthorization(provider);
      const now = Date.now();
      const requestIpHash = await hashOpaqueToken(c.req.header("CF-Connecting-IP")?.trim() || "unknown");
      await c.env.DB.prepare("DELETE FROM organization_oidc_transactions WHERE expires_at<=?")
        .bind(now-15*60_000).run();
      const inserted = await c.env.DB.prepare(`INSERT INTO organization_oidc_transactions
        (id,state_hash,organization_id,provider_id,intent,initiated_by_user_id,nonce,code_verifier_ciphertext,redirect_uri,expires_at,created_at,request_ip_hash)
        SELECT ?,?,?,?,'link',?,?,?,?,?,?,?
        WHERE (SELECT COUNT(*) FROM organization_oidc_transactions WHERE request_ip_hash=? AND created_at>?) < 20`)
        .bind(ulid(),await hashOpaqueToken(authorization.state),organizationId,providerId,c.get("auth").userId,
          authorization.nonce,await encryptOidcSecret(authorization.verifier,c.env.OIDC_ENCRYPTION_KEY),
          provider.redirect_uri,now+5*60_000,now,requestIpHash,requestIpHash,now-15*60_000).run();
      if ((inserted.meta?.changes ?? 0) !== 1) {
        throw new TooManyRequestsError("Too many OIDC attempts; try again later");
      }
      return c.redirect(authorization.authorizationUrl,302);
    });

  app.get(base+"/oidc/start/:organizationId/:providerId", async c => {
    const organizationId = requireUlidParam(c,"organizationId");
    const providerId = requireUlidParam(c,"providerId");
    if (!c.env.OIDC_ENCRYPTION_KEY) throw new BadRequestError("OIDC encryption key is not configured");
    const provider = await c.env.DB.prepare(`SELECT * FROM organization_oidc_providers
      WHERE id=? AND organization_id=? AND enabled=1`)
      .bind(providerId,organizationId).first<OidcProviderRecord>();
    if (!provider) throw new NotFoundError("Enabled OIDC provider not found");
    const authorization = await createOidcAuthorization(provider);
    const now = Date.now();
    const requestIpHash = await hashOpaqueToken(c.req.header("CF-Connecting-IP")?.trim() || "unknown");
    await c.env.DB.prepare("DELETE FROM organization_oidc_transactions WHERE expires_at<=?")
      .bind(now-15*60_000).run();
    const inserted = await c.env.DB.prepare(`INSERT INTO organization_oidc_transactions
      (id,state_hash,organization_id,provider_id,intent,initiated_by_user_id,nonce,code_verifier_ciphertext,redirect_uri,expires_at,created_at,request_ip_hash)
      SELECT ?,?,?,?,'login',NULL,?,?,?,?,?,?
      WHERE (SELECT COUNT(*) FROM organization_oidc_transactions WHERE request_ip_hash=? AND created_at>?) < 20`)
      .bind(ulid(),await hashOpaqueToken(authorization.state),organizationId,providerId,authorization.nonce,
        await encryptOidcSecret(authorization.verifier,c.env.OIDC_ENCRYPTION_KEY),provider.redirect_uri,now+5*60_000,now,requestIpHash,
        requestIpHash,now-15*60_000).run();
    if ((inserted.meta?.changes ?? 0) !== 1) {
      throw new TooManyRequestsError("Too many OIDC attempts; try again later");
    }
    return c.redirect(authorization.authorizationUrl,302);
  });

  app.get(base+"/oidc/callback", async c => {
    const state = c.req.query("state") ?? "";
    const code = c.req.query("code") ?? "";
    if (state.length < 40 || state.length > 256 || code.length < 1 || code.length > 4096) {
      throw new UnauthorizedError("OIDC response is invalid or expired");
    }
    if (!c.env.OIDC_ENCRYPTION_KEY || !c.env.OIDC_RETURN_URL) {
      throw new BadRequestError("OIDC callback is not configured");
    }
    const now = Date.now();
    const transaction = await c.env.DB.prepare(`UPDATE organization_oidc_transactions
      SET consumed_at=? WHERE state_hash=? AND consumed_at IS NULL AND expires_at>?
      RETURNING organization_id,provider_id,intent,initiated_by_user_id,nonce,code_verifier_ciphertext,redirect_uri`)
      .bind(now,await hashOpaqueToken(state),now).first<{
        organization_id:string;provider_id:string;intent:"login"|"link";initiated_by_user_id:string|null;
        nonce:string;code_verifier_ciphertext:string;redirect_uri:string;
      }>();
    if (!transaction) throw new UnauthorizedError("OIDC response is invalid or expired");
    const provider = await c.env.DB.prepare("SELECT * FROM organization_oidc_providers WHERE id=? AND organization_id=? AND enabled=1")
      .bind(transaction.provider_id,transaction.organization_id).first<OidcProviderRecord>();
    if (!provider || provider.redirect_uri!==transaction.redirect_uri || !provider.client_secret_ciphertext) {
      throw new UnauthorizedError("OIDC provider is unavailable");
    }
    const claims = await exchangeAndVerifyOidcCode({
      provider,code,nonce:transaction.nonce,
      verifier:await decryptOidcSecret(transaction.code_verifier_ciphertext,c.env.OIDC_ENCRYPTION_KEY),
      clientSecret:await decryptOidcSecret(provider.client_secret_ciphertext,c.env.OIDC_ENCRYPTION_KEY),
    });
    const returnUrl = new URL(c.env.OIDC_RETURN_URL);
    const allowedOrigins = (c.env.CORS_ALLOWED_ORIGINS ?? "").split(",").map(value=>value.trim()).filter(Boolean);
    if (returnUrl.protocol!=="https:" || !allowedOrigins.includes(returnUrl.origin) || returnUrl.username || returnUrl.password) {
      throw new BadRequestError("OIDC return URL must use an approved Amal origin");
    }
    if (transaction.intent === "link") {
      const userId = transaction.initiated_by_user_id;
      if (!userId) throw new UnauthorizedError("OIDC link transaction is invalid");
      const membership = await c.env.DB.prepare(`SELECT 1 FROM organization_memberships
        WHERE organization_id=? AND user_id=? AND status='active'`)
        .bind(transaction.organization_id,userId).first();
      const linkedAccount = await getAccountById(c.env.DB,userId);
      if (!membership || linkedAccount?.user.status !== "active") {
        throw new ForbiddenError("Organization membership is no longer active");
      }
      const existing = await c.env.DB.prepare("SELECT user_id FROM external_identities WHERE issuer=? AND subject=?")
        .bind(claims.issuer,claims.subject).first<{user_id:string}>();
      if (existing && existing.user_id!==userId) throw new ConflictError("This external identity is already linked to another Amal account");
      await runOrganizationMutationWithAudit(c.env.DB,()=>existing
        ? [c.env.DB.prepare("UPDATE external_identities SET last_authenticated_at=? WHERE issuer=? AND subject=? AND user_id=?")
            .bind(now,claims.issuer,claims.subject,userId)]
        : [c.env.DB.prepare(`INSERT INTO external_identities
            (issuer,subject,user_id,email,email_verified,linked_at,last_authenticated_at)
            VALUES(?,?,?,?,?,?,?)`)
            .bind(claims.issuer,claims.subject,userId,claims.email,claims.emailVerified?1:0,now,now)],
      {organizationId:transaction.organization_id,actorUserId:userId,action:existing
          ? "organization.identity.reauthenticated" : "organization.identity.linked",
        targetType:"external_identity",targetId:claims.subject,requestId:c.get("requestId"),occurredAt:now,
        payload:{issuer:claims.issuer,emailVerified:claims.emailVerified}});
      returnUrl.search = ""; returnUrl.hash = ""; returnUrl.searchParams.set("oidc","linked");
      return c.redirect(returnUrl.toString(),302);
    }
    const identity = await c.env.DB.prepare("SELECT user_id FROM external_identities WHERE issuer=? AND subject=?")
      .bind(claims.issuer,claims.subject).first<{user_id:string}>();
    if (!identity) throw new UnauthorizedError("This enterprise identity has not been linked to an Amal account");
    const membership = await c.env.DB.prepare(`SELECT 1 FROM organization_memberships
      WHERE organization_id=? AND user_id=? AND status='active'`)
      .bind(transaction.organization_id,identity.user_id).first();
    if (!membership) throw new ForbiddenError("This account is not an active member of the organization");
    const account = await getAccountById(c.env.DB,identity.user_id);
    if (!account || account.user.status!=="active") throw new UnauthorizedError("Amal account is unavailable");
    if (!account.roles.length) throw new ForbiddenError("Amal account has no assigned system role");
    const handoffCode = createOpaqueToken();
    const handoffCodeId=ulid();
    const handoffCodeHash=await hashOpaqueToken(handoffCode);
    await runOrganizationMutationWithAudit(c.env.DB,()=>[
      c.env.DB.prepare("UPDATE external_identities SET last_authenticated_at=? WHERE issuer=? AND subject=? AND user_id=?")
        .bind(now,claims.issuer,claims.subject,account.user.id),
      prepareAuthHandoffCode(c.env.DB,{
        id:handoffCodeId,userId:account.user.id,codeHash:handoffCodeHash,
        targetOrigin:returnUrl.origin,expiresAt:now+60_000,createdAt:now,
      }),
    ],{organizationId:transaction.organization_id,actorUserId:account.user.id,action:"organization.identity.authenticated",
      targetType:"external_identity",targetId:claims.subject,requestId:c.get("requestId"),occurredAt:now,
      payload:{issuer:claims.issuer}});
    returnUrl.searchParams.set("code",handoffCode);
    return c.redirect(returnUrl.toString(),302);
  });
}
