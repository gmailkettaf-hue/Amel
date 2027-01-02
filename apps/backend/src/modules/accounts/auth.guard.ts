import type { Context } from "hono";
import { ForbiddenError, ServiceUnavailableError, UnauthorizedError } from "@amal/errors";
import type { AuthContext, AuthGuard, Middleware } from "@amal/auth";
import type { Role } from "@amal/schemas";
import type { AppEnv } from "../../types";
import { verifyAccessToken } from "./services/crypto";

const ROLE_PERMISSIONS: Record<Role, readonly string[]> = {
  customer: ["organizations:create", "organizations:access", "accounts:read:self", "auth:handoff", "accounts:block", "accounts:unblock", "customers:profile:manage", "reels:interact", "artisans:portfolio:interact", "advertising:request:manage", "advertising:media:preview", "jobs:apply", "jobs:organization:publish", "jobs:manage:own"],
  artisan: ["organizations:create", "organizations:access", "accounts:read:self", "auth:handoff", "accounts:block", "accounts:unblock", "artisans:profile:manage", "reels:interact", "reels:publish", "artisans:portfolio:interact", "advertising:request:manage", "advertising:media:preview", "jobs:publish", "jobs:apply", "jobs:organization:publish", "jobs:manage:own"],
  admin: ["organizations:create", "organizations:access", "accounts:read:self", "auth:handoff", "accounts:read:any", "accounts:block", "accounts:unblock", "catalog:manage", "admin:moderation:manage", "reels:interact", "reels:publish", "artisans:portfolio:interact", "advertising:campaign:manage", "advertising:media:preview", "jobs:publish", "jobs:organization:publish", "jobs:manage:own"],
  super_admin: ["*"],
};

function middleware(operation: (context: Context<AppEnv>, next: () => Promise<void>) => Promise<void>): Middleware {
  return operation as Middleware;
}

export const accountsAuth: AuthGuard = {
  requireAuth() {
    return middleware(async (context, next) => {
      const authorization = context.req.header("Authorization");
      const token = authorization?.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
      if (!token) throw new UnauthorizedError("Bearer access token is required");
      if (!context.env.JWT_SECRET || context.env.JWT_SECRET.length < 32) {
        throw new ServiceUnavailableError("JWT_SECRET is not configured");
      }

      const tokenAuth = await verifyAccessToken(token, context.env.JWT_SECRET);
      if (!tokenAuth?.userId) throw new UnauthorizedError("Access token is invalid or expired");
      if (!tokenAuth.sessionId && context.env.APP_ENV !== "test") {
        throw new UnauthorizedError("Access token is missing its required session ID");
      }

      // JWT claims may outlive an account suspension or a role change. Resolve both
      // from the database on every authenticated request so revocation is immediate.
      const account = await context.env.DB.prepare(
        `SELECT u.status, s.id AS active_session_id
         FROM users u
         LEFT JOIN sessions s
           ON s.id = ? AND s.user_id = u.id AND s.expires_at > ? AND s.revoked_at IS NULL
         WHERE u.id = ? LIMIT 1`,
      ).bind(tokenAuth.sessionId ?? null, Date.now(), tokenAuth.userId)
        .first<{ status: string; active_session_id: string | null }>();
      if (!account || account.status !== "active") {
        throw new UnauthorizedError("Account is unavailable");
      }
      if (tokenAuth.sessionId && account.active_session_id !== tokenAuth.sessionId) {
        throw new UnauthorizedError("Session has been revoked or expired");
      }

      const roleRows = await context.env.DB.prepare(
        "SELECT role FROM user_roles WHERE user_id = ? ORDER BY role",
      ).bind(tokenAuth.userId).all<{ role: string }>();
      const roles = roleRows.results.map(row => row.role).filter((role): role is Role =>
        role === "customer" || role === "artisan" || role === "admin" || role === "super_admin"
      );
      if (roles.length === 0) throw new ForbiddenError("Account has no active role");

      const auth: AuthContext = { ...tokenAuth, roles };
      context.set("auth", auth);
      await next();
    });
  },
  requireRole(roles: string[]) {
    return middleware(async (context, next) => {
      const auth = context.get("auth") as AuthContext | undefined;
      if (!auth) throw new UnauthorizedError();
      if (!auth.roles.some(role => roles.includes(role))) throw new ForbiddenError("Role is not allowed");
      await next();
    });
  },
  requirePermission(permission: string) {
    return middleware(async (context, next) => {
      const auth = context.get("auth") as AuthContext | undefined;
      if (!auth) throw new UnauthorizedError();
      const allowed = auth.roles.some(role =>
        ROLE_PERMISSIONS[role as Role]?.includes("*") ||
        ROLE_PERMISSIONS[role as Role]?.includes(permission)
      );
      if (!allowed) throw new ForbiddenError("Permission is not allowed");
      await next();
    });
  },
};
