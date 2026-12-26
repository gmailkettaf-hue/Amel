import { Hono, type Context } from "hono";

import {
  blockUserSchema,
  emptyInputSchema,
  socialAuthSchema,
  socialNonceSchema,
  logoutSchema,
  refreshSchema,
  loginSchema,
  type LoginInput,
  type BlockUserInput,
  type SocialAuthInput,
  type RefreshInput,
  type SocialNonceInput,
} from "./schema";
import { requireUlidParam, validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth } from "./auth.guard";
import { AccountsService } from "./services/accounts.service";
import { SocialAuthService } from "./services/social-auth.service";
import { FirebaseAuthService } from "./services/firebase-auth.service";

function requestMeta(context: Context<AppEnv>) {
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

  app.post(`${base}/login`, validateInput(loginSchema), async context => {
    const input = context.get("validatedInput") as LoginInput;
    return context.json(await service(context).login(input, requestMeta(context)), 200);
  });

  app.post(`${base}/social/nonce`, validateInput(socialNonceSchema), async context => {
    const input = context.get("validatedInput") as SocialNonceInput;
    const challenge = await new SocialAuthService(context.env.DB, context.env).issueChallenge(input.provider, requestMeta(context));
    return context.json(challenge, 201);
  });

  app.post(`${base}/social`, validateInput(socialAuthSchema), async context => {
    const input = context.get("validatedInput") as SocialAuthInput;
    const result = await new SocialAuthService(context.env.DB, context.env)
      .authenticateWithChallenge(input, requestMeta(context));
    return context.json(result, 200);
  });

  app.post(`${base}/firebase/session`, async context => {
    let body: { idToken?: unknown };
    try { body = await context.req.json() as { idToken?: unknown }; }
    catch { return context.json({ message: "Invalid request body" }, 400); }
    if (typeof body.idToken !== "string" || body.idToken.length < 100 || body.idToken.length > 12000) {
      return context.json({ message: "A valid Firebase ID token is required" }, 400);
    }
    const result = await new FirebaseAuthService(context.env.DB, context.env)
      .createAmalSession(body.idToken, requestMeta(context));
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
