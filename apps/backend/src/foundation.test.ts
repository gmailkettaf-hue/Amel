import { describe, expect, it, vi } from "vitest";
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationError } from "@amal/errors";
import { logger, redact } from "@amal/logging";
import { roleSchema } from "@amal/schemas";
import type { Env } from "./types";
import { app } from "./index";
import { runMaintenance } from "./maintenance";

const env: Env = { APP_ENV: "dev", DB: {} as D1Database, JWT_SECRET: "foundation-test-secret-32-bytes-minimum" };

describe("foundation HTTP", () => {
  it("serves health and mandatory security headers", async () => {
    const response = await app.request("/health", undefined, env);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, service: "amal-backend" });
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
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
