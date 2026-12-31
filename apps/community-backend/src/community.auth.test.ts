import { afterEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { auth } from "./community.auth";
import type { CommunityEnv } from "./community.types";

const env = {
  APP_ENV: "staging",
  AMAL_AUTH_ORIGIN: "https://amal-backend-staging.wissal-algeria.workers.dev",
  DB: {} as D1Database,
};

function createApp() {
  const app = new Hono<CommunityEnv>();
  app.use("*", (c, next) => { c.set("requestId", "test-request"); return next(); });
  app.use("/api/*", auth);
  app.get("/api/test", c => c.json({ ok: true }));
  return app;
}

afterEach(() => vi.unstubAllGlobals());

describe("Community account-service delegation", () => {
  it("preserves an invalid-session response from the main backend", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));
    const response = await createApp().request("/api/test", {
      headers: { Authorization: "Bearer invalid-token" },
    }, env);
    expect(response.status).toBe(401);
  });

  it("does not misreport a missing upstream account route as an invalid user session", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("Not Found", { status: 404 })));
    const response = await createApp().request("/api/test", {
      headers: { Authorization: "Bearer existing-token" },
    }, env);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ message: expect.stringContaining("مسارها غير منشور") });
  });

  it("rejects a valid upstream account without an active role", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      id: "user-1", displayName: "Test", status: "active", roles: [],
    }), { status: 200, headers: { "Content-Type": "application/json" } })));
    const response = await createApp().request("/api/test", {
      headers: { Authorization: "Bearer existing-token" },
    }, env);
    expect(response.status).toBe(403);
  });
});
