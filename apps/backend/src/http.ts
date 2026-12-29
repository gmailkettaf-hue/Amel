import type { Context, MiddlewareHandler } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { AppError } from "@amal/errors";
import type { AppEnv } from "./types";
import { logger } from "@amal/logging";
import { BadRequestError, ServiceUnavailableError, TooManyRequestsError, ValidationError } from "@amal/errors";
import type { ZodTypeAny } from "zod";

const DEV_ORIGINS = new Set([
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:5175",
]);

const REQUEST_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/;

export function authRateLimitMiddleware(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (c.env.APP_ENV === "dev" || c.env.APP_ENV === "test") {
      await next();
      return;
    }
    const limiter = c.env.AUTH_RATE_LIMITER;
    const clientIp = c.req.header("CF-Connecting-IP")?.trim();
    if (!limiter || !clientIp) {
      throw new ServiceUnavailableError("Authentication protection is unavailable");
    }
    try {
      const result = await limiter.limit({ key: `${c.req.path}:${clientIp}` });
      if (!result.success) {
        c.header("Retry-After", "60");
        throw new TooManyRequestsError("Too many authentication attempts. Try again in one minute.");
      }
    } catch (error) {
      if (error instanceof TooManyRequestsError) throw error;
      throw new ServiceUnavailableError("Authentication protection is unavailable");
    }
    await next();
  };
}

export const requestIdMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const supplied = c.req.header("X-Request-Id")?.trim() ?? "";
  const requestId = REQUEST_ID_PATTERN.test(supplied) ? supplied : crypto.randomUUID();
  c.set("requestId", requestId);
  c.header("X-Request-Id", requestId);
  await next();
};

export const securityHeaders: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  if (c.req.url.startsWith("https://")) c.header("Strict-Transport-Security", "max-age=31536000");
  const dev = c.env.APP_ENV === "dev";
  c.header("Content-Security-Policy", dev
    ? "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' ws: wss: https:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
    : "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https:; connect-src 'self' https:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
};

export const corsWhitelist: MiddlewareHandler<AppEnv> = async (c, next) => {
  const origin = c.req.header("Origin");
  c.header("Vary", "Origin", { append: true });
  const configured = (c.env.CORS_ALLOWED_ORIGINS ?? "").split(",").map(v => v.trim()).filter(Boolean);
  const allowed = c.env.APP_ENV === "dev" ? new Set([...DEV_ORIGINS, ...configured]) : new Set(configured);

  if (origin && allowed.has(origin)) {
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Access-Control-Allow-Headers", "Authorization, Content-Type, Idempotency-Key, MCP-Protocol-Version, X-Request-Id");
    c.header("Access-Control-Expose-Headers", "X-Request-Id");
    c.header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  }
  if (c.req.method === "OPTIONS") {
    if (origin && !allowed.has(origin)) return c.body(null, 403);
    return c.body(null, 204);
  }
  await next();
};

export function installErrorHandler(app: import("hono").Hono<AppEnv>): void {
  app.onError((error, c) => {
    const appError = error instanceof AppError ? error : null;
    const status = (appError?.status ?? 500) as ContentfulStatusCode;
    const requestId = c.get("requestId") ?? crypto.randomUUID();
    const safeMessage = appError?.message ?? "An unexpected error occurred";
    c.header("X-Request-Id", requestId);
    logger.error("http.request.failed", { requestId, method: c.req.method, path: c.req.path, status, code: appError?.code ?? "INTERNAL_ERROR" });
    c.header("Content-Type", "application/problem+json; charset=utf-8");
    return c.json({
      type: `https://amal.dz/errors/${appError?.code.toLowerCase() ?? "internal_error"}`,
      title: appError?.message ?? "Internal Server Error",
      status,
      detail: safeMessage,
      code: appError?.code ?? "INTERNAL_ERROR",
      requestId,
      instance: c.req.path,
      ...(appError?.errors.length ? { errors: appError.errors } : {}),
      trace_id: requestId,
    }, status);
  });
}

export function requireUlidParam(context: Context<AppEnv>, field: string): string {
  const value = context.req.param(field) ?? "";
  if (!/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(value)) {
    throw new ValidationError([{ field, code: "invalid_format" }]);
  }
  return value;
}

export function validateInput(
  schema: ZodTypeAny,
  target: "json" | "none" | "query" = "json",
): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    let input: unknown = {};
    if (target === "json") {
      try {
        input = await c.req.json();
      } catch {
        throw new BadRequestError("Malformed JSON body");
      }
    } else if (target === "query") {
      input = c.req.query();
    }
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues.map(issue => ({
        field: issue.path.join("."),
        code: issue.code,
      })));
    }
    c.set("validatedInput", parsed.data);
    await next();
  };
}
