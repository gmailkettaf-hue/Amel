import { describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationError } from "@amal/errors";
import { logger, redact } from "@amal/logging";
import { roleSchema } from "@amal/schemas";
import type { Env } from "./types";
import { app } from "./index";
import { runMaintenance } from "./maintenance";
import { installErrorHandler, requestIdMiddleware, requireUlidParam } from "./http";
import { prepareAuditEvent } from "./audit";

const env: Env = { APP_ENV: "dev", DB: {} as D1Database, JWT_SECRET: "foundation-test-secret-32-bytes-minimum", AUTH_PEPPER: "foundation-test-auth-pepper-32-bytes-minimum" };

describe("foundation HTTP", () => {

  it("redacts sensitive audit metadata before preparing the insert", () => {
    let captured: unknown[] = [];
    const db = {
      prepare(sql: string) {
        expect(sql).toContain("INSERT INTO audit_events");
        return { bind(...values: unknown[]) { captured = values; return {} as D1PreparedStatement; } };
      },
    } as unknown as D1Database;
    prepareAuditEvent(db, {
      actorUserId: "01ARZ3NDEKTSV4RRFFQ69G5FC1",
      action: "account.roles.updated",
      targetType: "user",
      targetId: "01ARZ3NDEKTSV4RRFFQ69G5FC2",
      requestId: "audit-request-1",
      metadata: { email: "private@example.invalid", token: "secret", nextRoles: ["artisan"] },
    });
    const metadata = JSON.parse(String(captured[6])) as Record<string, unknown>;
    expect(metadata).toEqual({ email: "[REDACTED]", token: "[REDACTED]", nextRoles: ["artisan"] });
    expect(captured[5]).toBe("audit-request-1");
  });

  it("serves health and mandatory security headers", async () => {
    const response = await app.request("/health", undefined, env);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, service: "amal-backend" });
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
  });



  it("returns 429 with Retry-After when the Cloudflare auth limiter rejects a request", async () => {
    const limiter = { limit: vi.fn().mockResolvedValue({ success: false }) };
    const response = await app.request("/api/v1/accounts/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.10" },
      body: JSON.stringify({}),
    }, { ...env, APP_ENV: "staging", AUTH_RATE_LIMITER: limiter });
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(response.headers.get("X-Request-Id")).toBeTruthy();
    expect(limiter.limit).toHaveBeenCalledWith({ key: "/api/v1/accounts/login:203.0.113.10" });
  });

  it("fails closed when remote auth rate limiting is not configured", async () => {
    const response = await app.request("/api/v1/accounts/social/nonce", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.11" },
      body: JSON.stringify({ provider: "google" }),
    }, { ...env, APP_ENV: "production" });
    expect(response.status).toBe(503);
    const body = await response.json() as { code: string };
    expect(body.code).toBe("SERVICE_UNAVAILABLE");
  });

  it("accepts a safe request ID and echoes it in the response", async () => {
    const response = await app.request("/health", {
      headers: { "X-Request-Id": "client-request-123" },
    }, env);
    expect(response.headers.get("X-Request-Id")).toBe("client-request-123");
  });

  it("replaces an unsafe request ID with a generated identifier", async () => {
    const response = await app.request("/health", {
      headers: { "X-Request-Id": "bad request\\r\\nInjected: yes" },
    }, env);
    expect(response.headers.get("X-Request-Id")).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it("returns stable problem details without leaking unexpected exception text", async () => {
    const isolated = new Hono<AppEnv>();
    isolated.use("*", requestIdMiddleware);
    installErrorHandler(isolated);
    isolated.get("/failure", () => { throw new Error("database password and SQL details"); });
    const response = await isolated.request("/failure", {
      headers: { "X-Request-Id": "request-error-42" },
    }, env);
    const body = await response.json() as Record<string, unknown>;
    expect(response.status).toBe(500);
    expect(response.headers.get("Content-Type")).toContain("application/problem+json");
    expect(response.headers.get("X-Request-Id")).toBe("request-error-42");
    expect(body).toMatchObject({ status: 500, code: "INTERNAL_ERROR", requestId: "request-error-42" });
    expect(JSON.stringify(body)).not.toContain("database password");
    expect(JSON.stringify(body)).not.toContain("SQL details");
  });

  it("preserves typed application error codes and safe validation details", async () => {
    const isolated = new Hono<AppEnv>();
    isolated.use("*", requestIdMiddleware);
    installErrorHandler(isolated);
    isolated.get("/conflict", () => { throw new ConflictError("This operation conflicts with the current state"); });
    const response = await isolated.request("/conflict", undefined, env);
    const body = await response.json() as Record<string, unknown>;
    expect(response.status).toBe(409);
    expect(body).toMatchObject({ status: 409, code: "CONFLICT" });
    expect(body.requestId).toBe(response.headers.get("X-Request-Id"));
  });

  it("allows only the configured development origins", async () => {
    const allowed = await app.request("/health", {
      headers: { Origin: "http://localhost:5173" },
    }, env);
    expect(allowed.headers.get("Access-Control-Allow-Origin")).toBe("http://localhost:5173");

    const rejected = await app.request("/health", {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example" },
    }, env);
    expect(rejected.status).toBe(403);
  });

  it("enforces exact production CORS origins and handles preflight requests", async () => {
    const productionEnv: Env = {
      ...env,
      APP_ENV: "production",
      CORS_ALLOWED_ORIGINS: "https://customer.amal.dz, https://artisan.amal.dz, https://amal-reels.pages.dev",
    };
    const allowed = await app.request("https://api.amal.dz/health", {
      headers: { Origin: "https://customer.amal.dz" },
    }, productionEnv);
    expect(allowed.headers.get("Access-Control-Allow-Origin")).toBe("https://customer.amal.dz");
    expect(allowed.headers.get("Vary")).toBe("Origin");

    const reels = await app.request("https://api.amal.dz/api/v1/reels/feed", {
      method: "OPTIONS",
      headers: { Origin: "https://amal-reels.pages.dev" },
    }, productionEnv);
    expect(reels.status).toBe(204);
    expect(reels.headers.get("Access-Control-Allow-Origin")).toBe("https://amal-reels.pages.dev");

    const denied = await app.request("https://api.amal.dz/health", {
      method: "OPTIONS",
      headers: { Origin: "https://untrusted.example" },
    }, productionEnv);
    expect(denied.status).toBe(403);
    expect(denied.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(denied.headers.get("Vary")).toBe("Origin");

    const deniedActualRequest = await app.request("https://api.amal.dz/health", {
      headers: { Origin: "https://untrusted.example" },
    }, productionEnv);
    expect(deniedActualRequest.status).toBe(200);
    expect(deniedActualRequest.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(deniedActualRequest.headers.get("Vary")).toBe("Origin");

    const originless = await app.request("https://api.amal.dz/health", {
      method: "OPTIONS",
    }, productionEnv);
    expect(originless.status).toBe(204);
    expect(originless.headers.get("Vary")).toBe("Origin");
  });

  it("uses the production CSP and emits HSTS only for HTTPS requests", async () => {
    const productionEnv: Env = { ...env, APP_ENV: "production" };
    const secure = await app.request("https://api.amal.dz/health", undefined, productionEnv);
    const csp = secure.headers.get("Content-Security-Policy") ?? "";
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain("unsafe-inline");
    expect(secure.headers.get("Strict-Transport-Security")).toBe("max-age=31536000");

    const insecure = await app.request("/health", undefined, productionEnv);
    expect(insecure.headers.get("Strict-Transport-Security")).toBeNull();
  });
});

  it("accepts only canonical 128-bit ULIDs in route parameters", () => {
    const context = (value: string) => ({
      req: { param: () => value },
    }) as unknown as Parameters<typeof requireUlidParam>[0];

    expect(requireUlidParam(context("01ARZ3NDEKTSV4RRFFQ69G5FAV"), "id"))
      .toBe("01ARZ3NDEKTSV4RRFFQ69G5FAV");
    expect(() => requireUlidParam(context("81ARZ3NDEKTSV4RRFFQ69G5FAV"), "id")).toThrow(ValidationError);
    expect(() => requireUlidParam(context("01ARZ3NDEKTSV4RRFFQ69G5FAI"), "id")).toThrow(ValidationError);
    expect(() => requireUlidParam(context("01ARZ3NDEKTSV4RRFFQ69G5FA"), "id")).toThrow(ValidationError);
  });
  
describe("foundation maintenance", () => {
  it("executes bounded maintenance in one D1 batch", async () => {
    let captured: Array<{ sql: string; values: unknown[] }> = [];
    const db = {
      prepare(sql: string) {
        return {
          bind(...values: unknown[]) {
            return { sql, values };
          },
        };
      },
      async batch(statements: Array<{ sql: string; values: unknown[] }>) {
        captured = statements;
        return [];
      },
    } as unknown as D1Database;

    await runMaintenance(db, 1_000_000);
    expect(captured).toHaveLength(6);
    expect(captured[0].sql).toContain("INSERT OR IGNORE INTO _outbox_dlq");
    expect(captured[1].sql).toContain("DELETE FROM _outbox");
    expect(captured[1].sql).toContain("FROM _outbox");
    expect(captured[1].sql).not.toContain("FROM _outbox_dlq");
    expect(captured.every(statement => statement.sql.includes("LIMIT 500"))).toBe(true);
  });
});

describe("shared logging", () => {
  it("redacts sensitive values recursively without hiding safe fields", () => {
    expect(redact({
      user: { email: "private@example.com", phone: "+213000000000", displayName: "Amal" },
      request: { ip: "192.0.2.1", route: "/health" },
      metadata: [{ token: "secret", count: 2 }],
    })).toEqual({
      user: { email: "[REDACTED]", phone: "[REDACTED]", displayName: "Amal" },
      request: { ip: "[REDACTED]", route: "/health" },
      metadata: [{ token: "[REDACTED]", count: 2 }],
    });
  });

  it("marks cyclic references instead of crashing redaction", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(redact(circular)).toEqual({ self: "[Circular]" });
  });

  it("writes all log levels through their matching console method", () => {
    const info = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    logger.info("started", { requestId: "r1" });
    logger.warn("slow", {});
    logger.error("failed", {});
    expect(info).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });
});

describe("shared schemas", () => {
  it("accepts only the four constitution roles", () => {
    expect(roleSchema.options).toEqual(["customer", "artisan", "admin", "super_admin"]);
    expect(roleSchema.safeParse("customer").success).toBe(true);
    expect(roleSchema.safeParse("owner").success).toBe(false);
  });
});

describe("shared errors", () => {
  it("exposes the standard domain error status map", () => {
    expect(new ValidationError([{ field: "phone", code: "invalid_format" }]).status).toBe(422);
    expect(new UnauthorizedError().status).toBe(401);
    expect(new ForbiddenError().status).toBe(403);
    expect(new NotFoundError().status).toBe(404);
    expect(new ConflictError().status).toBe(409);
  });
});
