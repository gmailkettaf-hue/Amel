import { Hono, type Context } from "hono";
import { z } from "zod";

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
import { createOpaqueToken, hashOpaqueToken, signAccessToken } from "./services/crypto";
import { ulid } from "ulid";
import { UnauthorizedError } from "@amal/errors";

const authHandoffSchema = z.object({ targetUrl: z.string().url().max(2048) }).strict();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requestMeta(context: Context<AppEnv>) {
  const clientIp = context.req.header("CF-Connecting-IP")?.trim();
  return {
    ip: clientIp || "unknown",
    userAgent: context.req.header("User-Agent") ?? null,
  };
}

const REFRESH_COOKIE_NAME = "amal_refresh";
const REFRESH_COOKIE_MAX_AGE = 30 * 24 * 60 * 60;

function readRefreshCookie(context: Context<AppEnv>): string | null {
  const cookieHeader = context.req.header("Cookie") ?? "";
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== REFRESH_COOKIE_NAME) continue;
    const value = part.slice(separator + 1).trim();
    return /^[A-Za-z0-9_-]{32,128}$/.test(value) ? value : null;
  }
  return null;
}

function setRefreshCookie(context: Context<AppEnv>, token: string): void {
  const crossSite = context.env.APP_ENV === "production" || context.env.APP_ENV === "staging";
  const attributes = [
    `${REFRESH_COOKIE_NAME}=${token}`,
    "HttpOnly",
    "Path=/api/v1/accounts",
    `Max-Age=${REFRESH_COOKIE_MAX_AGE}`,
    crossSite ? "SameSite=None" : "SameSite=Lax",
    ...(crossSite ? ["Secure", "Partitioned"] : []),
  ];
  context.header("Set-Cookie", attributes.join("; "), { append: true });
}

function clearRefreshCookie(context: Context<AppEnv>): void {
  const crossSite = context.env.APP_ENV === "production" || context.env.APP_ENV === "staging";
  context.header("Set-Cookie", [
    `${REFRESH_COOKIE_NAME}=`,
    "HttpOnly",
    "Path=/api/v1/accounts",
    "Max-Age=0",
    crossSite ? "SameSite=None" : "SameSite=Lax",
    ...(crossSite ? ["Secure", "Partitioned"] : []),
  ].join("; "), { append: true });
}

function sessionPayload(context: Context<AppEnv>, session: {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: { id: string; phone: string | null; displayName: string; roles: string[] };
}) {
  setRefreshCookie(context, session.refreshToken);
  const { refreshToken: _refreshToken, ...publicSession } = session;
  return publicSession;
}

function cookieOriginAllowed(context: Context<AppEnv>): boolean {
  const origin = context.req.header("Origin");
  if (!origin) return context.env.APP_ENV === "dev" || context.env.APP_ENV === "test";
  const allowedOrigins = (context.env.CORS_ALLOWED_ORIGINS ?? "").split(",").map(value => value.trim()).filter(Boolean);
  const localDevelopmentOrigin = context.env.APP_ENV === "dev" &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  return allowedOrigins.includes(origin) || localDevelopmentOrigin;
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
    const session = await service(context).login(input, requestMeta(context));
    return context.json(sessionPayload(context, session), 200);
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
    return context.json(sessionPayload(context, result), 200);
  });

  app.post(`${base}/firebase/session`, async context => {
    let body: unknown;
    try { body = await context.req.json(); }
    catch { return context.json({ message: "Invalid request body" }, 400); }
    if (!isRecord(body) || typeof body.idToken !== "string" || body.idToken.length < 100 || body.idToken.length > 12000) {
      return context.json({ message: "A valid Firebase ID token is required" }, 400);
    }
    const result = await new FirebaseAuthService(context.env.DB, context.env)
      .createAmalSession(body.idToken, requestMeta(context));
    return context.json(sessionPayload(context, result), 200);
  });

  app.post(
    `${base}/handoff`,
    accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer", "artisan", "admin", "super_admin"]),
    accountsAuth.requirePermission("auth:handoff"),
    validateInput(authHandoffSchema),
    async context => {
    const body = context.get("validatedInput") as { targetUrl: string };
    const target = new URL(body.targetUrl);
    const allowedOrigins = (context.env.CORS_ALLOWED_ORIGINS ?? "").split(",").map(value => value.trim()).filter(Boolean);
    const localDevelopmentOrigin = context.env.APP_ENV === "dev" && target.protocol === "http:" &&
      (target.hostname === "localhost" || target.hostname === "127.0.0.1");
    if ((!localDevelopmentOrigin && (target.protocol !== "https:" || !allowedOrigins.includes(target.origin))) ||
        target.username || target.password) {
      return context.json({ message: "Destination is not an approved Amal application" }, 403);
    }
    const code = createOpaqueToken();
    const now = Date.now();
    await context.env.DB.prepare("DELETE FROM auth_handoff_codes WHERE expires_at <= ?").bind(now).run();
    const issued = await context.env.DB.prepare(`
      INSERT INTO auth_handoff_codes (id, user_id, code_hash, target_origin, expires_at, created_at)
      SELECT ?, ?, ?, ?, ?, ?
      WHERE (SELECT COUNT(*) FROM auth_handoff_codes WHERE user_id = ? AND created_at > ?) < 20
    `).bind(ulid(), context.get("auth").userId, await hashOpaqueToken(code), target.origin, now + 60_000, now,
      context.get("auth").userId, now - 60_000).run();
    if ((issued.meta?.changes ?? 0) !== 1) return context.json({ message: "Too many application handoffs; try again shortly" }, 429);
    return context.json({ code, expiresAt: now + 60_000 }, 201);
  });

  app.post(`${base}/handoff/exchange`, async context => {
    let body: unknown;
    try { body = await context.req.json(); }
    catch { return context.json({ message: "Invalid request body" }, 400); }
    if (!isRecord(body)) return context.json({ message: "Invalid request body" }, 400);
    const code = typeof body.code === "string" ? body.code : "";
    const origin = context.req.header("Origin") ?? "";
    const allowedOrigins = (context.env.CORS_ALLOWED_ORIGINS ?? "").split(",").map(value => value.trim()).filter(Boolean);
    const localDevelopmentOrigin = context.env.APP_ENV === "dev" &&
      /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    if (code.length < 40 || code.length > 256 || (!allowedOrigins.includes(origin) && !localDevelopmentOrigin)) {
      return context.json({ message: "Invalid or expired sign-in handoff" }, 401);
    }
    const now = Date.now();
    const consumed = await context.env.DB.prepare(
      "UPDATE auth_handoff_codes SET consumed_at = ? WHERE code_hash = ? AND target_origin = ? AND consumed_at IS NULL AND expires_at > ? RETURNING user_id",
    ).bind(now, await hashOpaqueToken(code), origin, now).first<{ user_id: string }>();
    if (!consumed) return context.json({ message: "Invalid or expired sign-in handoff" }, 401);
    if (!context.env.JWT_SECRET || context.env.JWT_SECRET.length < 32) {
      return context.json({ message: "Authentication service is not configured" }, 503);
    }
    const user = await context.env.DB.prepare(
      "SELECT id, phone, display_name, status FROM users WHERE id = ? LIMIT 1",
    ).bind(consumed.user_id).first<{ id: string; phone: string | null; display_name: string; status: string }>();
    if (!user || user.status !== "active") return context.json({ message: "Account is unavailable" }, 403);
    const roleRows = await context.env.DB.prepare(
      "SELECT role FROM user_roles WHERE user_id = ? ORDER BY role",
    ).bind(user.id).all<{ role: string }>();
    const roles = roleRows.results.map(row => row.role);
    if (!roles.length) return context.json({ message: "Account has no assigned role" }, 403);
    const refreshToken = createOpaqueToken();
    const refreshHash = await hashOpaqueToken(refreshToken);
    const sessionId = ulid();
    const access = await signAccessToken(user.id, roles, context.env.JWT_SECRET, now, sessionId);
    await context.env.DB.prepare(
      "INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, created_at, last_used_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind(sessionId, user.id, refreshHash, now + 30 * 24 * 60 * 60 * 1000, now, now, context.req.header("CF-Connecting-IP") ?? "unknown", context.req.header("User-Agent") ?? null).run();
    return context.json(sessionPayload(context, {
      accessToken: access.token, refreshToken, tokenType: "Bearer" as const, expiresIn: access.expiresIn,
      user: { id: user.id, phone: user.phone, displayName: user.display_name, roles },
    }), 200);
  });

  app.post(`${base}/refresh`, validateInput(refreshSchema), async context => {
    const input = context.get("validatedInput") as RefreshInput;
    const cookieToken = readRefreshCookie(context);
    if (cookieToken && !cookieOriginAllowed(context)) {
      throw new UnauthorizedError("Refresh request origin is not allowed");
    }
    const refreshToken = cookieToken ?? input.refreshToken;
    if (!refreshToken) throw new UnauthorizedError("Refresh session is missing");
    const session = await service(context).refresh(refreshToken, requestMeta(context));
    return context.json(sessionPayload(context, session), 200);
  });

  app.post(`${base}/logout`, validateInput(logoutSchema), async context => {
    const input = context.get("validatedInput") as RefreshInput;
    const cookieToken = readRefreshCookie(context);
    if (cookieToken && !cookieOriginAllowed(context)) {
      throw new UnauthorizedError("Logout request origin is not allowed");
    }
    const refreshToken = cookieToken ?? input.refreshToken;
    if (refreshToken) await service(context).logout(refreshToken);
    clearRefreshCookie(context);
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
