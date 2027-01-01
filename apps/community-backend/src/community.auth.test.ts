import { describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { auth } from "./community.auth";
import type { CommunityEnv } from "./community.types";

function createApp(upstreamResponse: Response) {
  const serviceFetch = vi.fn(async (_request: Request) => upstreamResponse.clone());
  const app = new Hono<CommunityEnv>();
  app.use("*", (c, next) => { c.set("requestId", "test-request"); return next(); });
  app.use("/api/*", auth);
  app.get("/api/test", c => c.json({ ok: true, user: c.get("user") }));
  const env: CommunityEnv["Bindings"] = {
    APP_ENV: "staging",
    AMAL_AUTH: { fetch: serviceFetch } as unknown as Fetcher,
    DB: {} as D1Database,
  };
  return { app, env, serviceFetch };
}

describe("Community account-service delegation", () => {
  it("uses the internal service binding and preserves an invalid-session response", async () => {
    const { app, env, serviceFetch } = createApp(new Response("{}", { status: 401 }));
    const response = await app.request("/api/test", {
      headers: { Authorization: "Bearer invalid-token" },
    }, env);
    expect(response.status).toBe(401);
    expect(serviceFetch).toHaveBeenCalledTimes(1);
    const request = serviceFetch.mock.calls[0][0];
    expect(request.url).toBe("https://amal-auth.internal/api/v1/accounts/me");
    expect(request.headers.get("Authorization")).toBe("Bearer invalid-token");
    expect(request.headers.get("X-Request-Id")).toBe("test-request");
  });

  it("maps upstream service failures to an unavailable response", async () => {
    const { app, env } = createApp(new Response("Unavailable", { status: 503 }));
    const response = await app.request("/api/test", {
      headers: { Authorization: "Bearer existing-token" },
    }, env);
    expect(response.status).toBe(503);
  });

  it("rejects a valid upstream account without an active role", async () => {
    const { app, env } = createApp(new Response(JSON.stringify({
      id: "user-1", displayName: "Test", status: "active", roles: [],
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    const response = await app.request("/api/test", {
      headers: { Authorization: "Bearer existing-token" },
    }, env);
    expect(response.status).toBe(403);
  });

  it("sets the verified account context for a valid active user", async () => {
    const { app, env } = createApp(new Response(JSON.stringify({
      id: "user-1", displayName: "Test User", status: "active", roles: ["customer"],
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    const response = await app.request("/api/test", {
      headers: { Authorization: "Bearer valid-token" },
    }, env);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ok: true,
      user: { id: "user-1", displayName: "Test User", roles: ["customer"] },
    });
  });
});
