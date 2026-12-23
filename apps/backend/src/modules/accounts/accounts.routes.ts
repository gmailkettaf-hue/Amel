import { Hono, type Context } from "hono";
import { ValidationError } from "@amal/errors";
import {
  blockUserSchema,
  emptyInputSchema,
  loginSchema,
  logoutSchema,
  refreshSchema,
  registerSchema,
  requestOtpSchema,
  verifyOtpSchema,
  type BlockUserInput,
  type LoginInput,
  type RefreshInput,
  type RegisterInput,
  type RequestOtpInput,
  type VerifyOtpInput,
} from "./schema";
import { validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth } from "./auth.guard";
import { AccountsService } from "./services/accounts.service";
import { constantTimeEqual } from "./services/crypto";

function requestMeta(context: Context<AppEnv>) {
  const forwarded = context.req.header("CF-Connecting-IP") ??
    context.req.header("X-Forwarded-For")?.split(",")[0]?.trim();
  return {
    ip: forwarded || "unknown",
    userAgent: context.req.header("User-Agent") ?? null,
  };
}

function service(context: Context<AppEnv>) {
  return new AccountsService(context.env.DB, context.env);
}

function userIdParam(context: Context<AppEnv>): string {
  const userId = context.req.param("userId") ?? "";
  if (!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(userId)) {
    throw new ValidationError([{ field: "userId", code: "invalid_format" }]);
  }
  return userId;
}

export function registerAccountsRoutes(app: Hono<AppEnv>): void {
  const base = "/api/v1/accounts";

  app.post(`${base}/bootstrap-owner`, async context => {
    const configuredSecret = context.env.OWNER_BOOTSTRAP_SECRET;
    const suppliedSecret = context.req.header("x-owner-bootstrap-secret") ?? "";
    if (!configuredSecret || configuredSecret.length < 32) {
      return context.json({ error: "Owner bootstrap is not configured" }, 503);
    }
    if (!suppliedSecret || !constantTimeEqual(
      new TextEncoder().encode(suppliedSecret),
      new TextEncoder().encode(configuredSecret),
    )) {
      return context.json({ error: "Unauthorized" }, 401);
    }

    const phone = "+213552165182";
    const email = "gmailkettaf@gmail.com";
    const now = Date.now();
    const results = await context.env.DB.batch([
      context.env.DB.prepare(`
        INSERT INTO owner_bootstrap_lock (singleton, owner_user_id, created_at)
        SELECT 1, id, ?
        FROM users
        WHERE phone = ? AND status = 'active'
          AND (email IS NULL OR email = ?)
          AND NOT EXISTS (SELECT 1 FROM users WHERE email = ? AND phone <> ?)
          AND NOT EXISTS (SELECT 1 FROM owner_bootstrap_lock WHERE singleton = 1)
        LIMIT 1
      `).bind(now, phone, email, email, phone),
      context.env.DB.prepare(`
        UPDATE users SET email = ?, updated_at = ?
        WHERE id = (SELECT owner_user_id FROM owner_bootstrap_lock WHERE singleton = 1)
          AND changes() = 1
      `).bind(email, now),
      context.env.DB.prepare(`
        INSERT INTO user_roles (user_id, role, assigned_at)
        SELECT owner_user_id, 'super_admin', ?
        FROM owner_bootstrap_lock
        WHERE singleton = 1 AND changes() = 1
          AND NOT EXISTS (
            SELECT 1 FROM user_roles
            WHERE user_id = owner_bootstrap_lock.owner_user_id AND role = 'super_admin'
          )
      `).bind(now),
      context.env.DB.prepare(`
        INSERT INTO owner_bootstrap_audit (id, owner_user_id, action, created_at)
        SELECT 'owner-bootstrap-v1', owner_user_id, 'owner_promoted', ?
        FROM owner_bootstrap_lock
        WHERE singleton = 1
          AND EXISTS (SELECT 1 FROM users WHERE id = owner_bootstrap_lock.owner_user_id AND email = ?)
          AND EXISTS (SELECT 1 FROM user_roles WHERE user_id = owner_bootstrap_lock.owner_user_id AND role = 'super_admin')
          AND NOT EXISTS (SELECT 1 FROM owner_bootstrap_audit WHERE id = 'owner-bootstrap-v1')
      `).bind(now, email),
    ]);
    if (results[0].meta.changes !== 1) {
      return context.json({ error: "Owner bootstrap already used or owner identity does not match" }, 409);
    }
    return context.json({ status: "owner_bootstrapped" }, 200);
  });

  app.post(`${base}/register`, validateInput(registerSchema), async context => {
    const result = await service(context).register(
      context.get("validatedInput") as RegisterInput,
      requestMeta(context),
    );
    return context.json(result, 201);
  });

  app.post(`${base}/request-otp`, validateInput(requestOtpSchema), async context => {
    const result = await service(context).requestOtp(
      context.get("validatedInput") as RequestOtpInput,
      requestMeta(context),
    );
    return context.json(result, 200);
  });

  app.post(`${base}/verify-otp`, validateInput(verifyOtpSchema), async context => {
    const result = await service(context).verifyOtp(
      context.get("validatedInput") as VerifyOtpInput,
      requestMeta(context),
    );
    return context.json(result, 200);
  });

  app.post(`${base}/login`, validateInput(loginSchema), async context => {
    const result = await service(context).login(
      context.get("validatedInput") as LoginInput,
      requestMeta(context),
    );
    return context.json(result, 200);
  });

  app.post(`${base}/refresh`, validateInput(refreshSchema), async context => {
    const input = context.get("validatedInput") as RefreshInput;
    return context.json(await service(context).refresh(input.refreshToken, requestMeta(context)), 200);
  });

  app.post(`${base}/logout`, validateInput(logoutSchema), async context => {
    const input = context.get("validatedInput") as RefreshInput;
    await service(context).logout(input.refreshToken);
    return context.body(null, 204);
  });

  app.get(
    `${base}/me`,
    accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer", "artisan", "admin", "super_admin"]),
    accountsAuth.requirePermission("accounts:read:self"),
    validateInput(emptyInputSchema, "none"),
    async context => context.json(await service(context).me(context.get("auth").userId), 200),
  );

  app.post(
    `${base}/blocks/:userId`,
    accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer", "artisan", "admin", "super_admin"]),
    accountsAuth.requirePermission("accounts:block"),
    validateInput(blockUserSchema),
    async context => {
      const input = context.get("validatedInput") as BlockUserInput;
      await service(context).blockUser(context.get("auth").userId, userIdParam(context), input.reason);
      return context.body(null, 204);
    },
  );

  app.delete(
    `${base}/blocks/:userId`,
    accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer", "artisan", "admin", "super_admin"]),
    accountsAuth.requirePermission("accounts:unblock"),
    validateInput(emptyInputSchema, "none"),
    async context => {
      await service(context).unblockUser(context.get("auth").userId, userIdParam(context));
      return context.body(null, 204);
    },
  );
}
