import { Hono } from "hono";
import { z } from "zod";
import { ulid } from "ulid";

import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, TooManyRequestsError, UnauthorizedError } from "@amal/errors";
import { validateInput, requireUlidParam } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth, createAuthHandoffCode, createOpaqueToken, findActiveAccountByEmail, getAccountById, hashOpaqueToken, listAccountSummaries } from "../accounts";
import { appendOrganizationAuditEvent, verifyOrganizationAuditChain } from "./services/organization-audit.service";
import { createOrganizationWithOwner, transferOrganizationOwnership } from "./services/organizations.service";
import { requireOrganizationMembership, requireOrganizationRole } from "./access";
import { createOidcAuthorization, decryptOidcSecret, encryptOidcSecret, exchangeAndVerifyOidcCode, validateOidcIssuer, type OidcProviderRecord } from "./services/oidc.service";

const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$/),
}).strict();


const addMemberSchema = z.object({
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
  role: z.enum(["admin","manager","member","auditor"]),
}).strict();



const createOidcProviderSchema = z.object({
  issuer: z.string().url().max(500).refine(value => value.startsWith("https://"), "Issuer must use HTTPS"),
  clientId: z.string().trim().min(1).max(500),
  clientSecret: z.string().min(1).max(4000),
}).strict();

const enableOidcProviderSchema = z.object({ enabled:z.boolean() }).strict();

const transferOwnershipSchema = z.object({
  targetUserId: z.string().regex(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/),
}).strict();

const auditExportSchema = z.object({
  afterSequence:z.coerce.number().int().min(0).default(0),
  limit:z.coerce.number().int().min(1).max(500).default(200),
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
      await c.env.DB.prepare(`INSERT INTO organization_oidc_providers
        (id,organization_id,issuer,client_id,redirect_uri,scopes,enabled,created_by,created_at,updated_at,client_secret_ciphertext)
        VALUES(?,?,?,?,?,'openid email profile',0,?,?,?,?)`)
        .bind(id,organizationId,issuer,input.clientId,callback.toString(),c.get("auth").userId,now,now,encryptedSecret).run();
      try {
        await appendOrganizationAuditEvent(c.env.DB,{
          organizationId,actorUserId:c.get("auth").userId,action:"organization.oidc_provider.created",
          targetType:"oidc_provider",targetId:id,requestId:c.req.header("CF-Ray") ?? null,
          payload:{issuer,clientId:input.clientId,enabled:false},
        });
      } catch (error) {
        await c.env.DB.prepare("DELETE FROM organization_oidc_providers WHERE id=?").bind(id).run();
        throw error;
      }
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
      await c.env.DB.prepare("UPDATE organization_oidc_providers SET enabled=?,updated_at=? WHERE id=? AND organization_id=?")
        .bind(enabled?1:0,Date.now(),providerId,organizationId).run();
      try {
        await appendOrganizationAuditEvent(c.env.DB,{
          organizationId,actorUserId:c.get("auth").userId,action:"organization.oidc_provider.status_changed",
          targetType:"oidc_provider",targetId:providerId,requestId:c.req.header("CF-Ray") ?? null,
          payload:{before:provider.enabled===1,after:enabled},
        });
      } catch (error) {
        await c.env.DB.prepare("UPDATE organization_oidc_providers SET enabled=?,updated_at=? WHERE id=? AND organization_id=?")
          .bind(provider.enabled,Date.now(),providerId,organizationId).run();
        throw error;
      }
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
      const attempts = await c.env.DB.prepare("SELECT COUNT(*) AS total FROM organization_oidc_transactions WHERE request_ip_hash=? AND created_at>?")
        .bind(requestIpHash,now-15*60_000).first<{total:number}>();
      if ((attempts?.total ?? 0) >= 20) throw new TooManyRequestsError("Too many OIDC attempts; try again later");
      await c.env.DB.prepare("DELETE FROM organization_oidc_transactions WHERE expires_at<=?")
        .bind(now-15*60_000).run();
      await c.env.DB.prepare(`INSERT INTO organization_oidc_transactions
        (id,state_hash,organization_id,provider_id,intent,initiated_by_user_id,nonce,code_verifier_ciphertext,redirect_uri,expires_at,created_at,request_ip_hash)
        VALUES(?,?,?,?,'link',?,?,?,?,?,?,?)`)
        .bind(ulid(),await hashOpaqueToken(authorization.state),organizationId,providerId,c.get("auth").userId,
          authorization.nonce,await encryptOidcSecret(authorization.verifier,c.env.OIDC_ENCRYPTION_KEY),
          provider.redirect_uri,now+5*60_000,now,requestIpHash).run();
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
    const attempts = await c.env.DB.prepare("SELECT COUNT(*) AS total FROM organization_oidc_transactions WHERE request_ip_hash=? AND created_at>?")
      .bind(requestIpHash,now-15*60_000).first<{total:number}>();
    if ((attempts?.total ?? 0) >= 20) throw new TooManyRequestsError("Too many OIDC attempts; try again later");
    await c.env.DB.prepare("DELETE FROM organization_oidc_transactions WHERE expires_at<=?")
      .bind(now-15*60_000).run();
    await c.env.DB.prepare(`INSERT INTO organization_oidc_transactions
      (id,state_hash,organization_id,provider_id,intent,initiated_by_user_id,nonce,code_verifier_ciphertext,redirect_uri,expires_at,created_at,request_ip_hash)
      VALUES(?,?,?,?,'login',NULL,?,?,?,?,?,?)`)
      .bind(ulid(),await hashOpaqueToken(authorization.state),organizationId,providerId,authorization.nonce,
        await encryptOidcSecret(authorization.verifier,c.env.OIDC_ENCRYPTION_KEY),provider.redirect_uri,now+5*60_000,now,requestIpHash).run();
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
      if (!existing) {
        await c.env.DB.prepare(`INSERT INTO external_identities
          (issuer,subject,user_id,email,email_verified,linked_at,last_authenticated_at)
          VALUES(?,?,?,?,?,?,?)`)
          .bind(claims.issuer,claims.subject,userId,claims.email,claims.emailVerified?1:0,now,now).run();
      }
      try {
        await appendOrganizationAuditEvent(c.env.DB,{
          organizationId:transaction.organization_id,actorUserId:userId,action:existing
            ? "organization.identity.reauthenticated" : "organization.identity.linked",
          targetType:"external_identity",targetId:claims.subject,requestId:c.req.header("CF-Ray") ?? null,
          payload:{issuer:claims.issuer,emailVerified:claims.emailVerified},
        });
      } catch (error) {
        if (!existing) {
          await c.env.DB.prepare("DELETE FROM external_identities WHERE issuer=? AND subject=? AND user_id=?")
            .bind(claims.issuer,claims.subject,userId).run();
        }
        throw error;
      }
      await c.env.DB.prepare("UPDATE external_identities SET last_authenticated_at=? WHERE issuer=? AND subject=? AND user_id=?")
        .bind(now,claims.issuer,claims.subject,userId).run();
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
    await appendOrganizationAuditEvent(c.env.DB,{
      organizationId:transaction.organization_id,actorUserId:account.user.id,action:"organization.identity.authenticated",
      targetType:"external_identity",targetId:claims.subject,requestId:c.req.header("CF-Ray") ?? null,
      payload:{issuer:claims.issuer},
    });
    await c.env.DB.prepare("UPDATE external_identities SET last_authenticated_at=? WHERE issuer=? AND subject=? AND user_id=?")
      .bind(now,claims.issuer,claims.subject,account.user.id).run();
    const handoffCode = createOpaqueToken();
    await createAuthHandoffCode(c.env.DB,{
      id:ulid(),userId:account.user.id,codeHash:await hashOpaqueToken(handoffCode),
      targetOrigin:returnUrl.origin,expiresAt:now+60_000,createdAt:now,
    });
    returnUrl.searchParams.set("code",handoffCode);
    return c.redirect(returnUrl.toString(),302);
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
      const user = await findActiveAccountByEmail(c.env.DB,input.email);
      if (!user) throw new NotFoundError("Active user account not found");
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
      await transferOrganizationOwnership(c.env.DB, {
        organizationId,
        previousOwnerId: actor,
        newOwnerId: targetUserId,
        previousTargetRole: target.role,
        requestId: c.req.header("CF-Ray") ?? null,
      });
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
