import { Hono, type Context } from "hono";

import {
  blockUserSchema,
  emptyInputSchema,
  loginSchema,
  socialAuthSchema,
  logoutSchema,
  refreshSchema,
  registerSchema,
  requestOtpSchema,
  verifyOtpSchema,
  type BlockUserInput,
  type LoginInput,
  type SocialAuthInput,
  type RefreshInput,
  type RegisterInput,
  type RequestOtpInput,
  type VerifyOtpInput,
} from "./schema";
import { requireUlidParam, validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth } from "./auth.guard";
import { AccountsService } from "./services/accounts.service";
import { SocialAuthService } from "./services/social-auth.service";

function requestMeta(context: Context<AppEnv>) {
  // Cloudflare overwrites CF-Connecting-IP at the trusted edge. Do not fall back
  // to X-Forwarded-For: clients can supply that header and evade IP rate limits.
  const clientIp = context.req.header("CF-Connecting-IP")?.trim();
  return {
    ip: clientIp || "unknown",
    userAgent: context.req.header("User-Agent") ?? null,
  };
}

function service(context: Context<AppEnv>) {
  return new AccountsService(context.env.DB, context.env);
}

function userIdParam(context: Context<AppEnv>): string {
  return requireUlidParam(context, "userId");
}

export function registerAccountsRoutes(app: Hono<AppEnv>): void {
  const base = "/api/v1/accounts";

  app.post(`${base}/social`, validateInput(socialAuthSchema), async context => {
    const input = context.get("validatedInput") as SocialAuthInput;
    const result = await new SocialAuthService(context.env.DB, context.env).authenticate(input, requestMeta(context));
    return context.json(result, 200);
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
