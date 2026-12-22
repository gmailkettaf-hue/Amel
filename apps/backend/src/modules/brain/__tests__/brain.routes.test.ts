import { afterEach, describe, expect, it, vi } from "vitest";
import { Hono, type Context, type MiddlewareHandler, type Next } from "hono";
import { registerBrainRoutes } from "../brain.routes";
import type { AppEnv, Env } from "../../../types";

const pass: MiddlewareHandler<AppEnv> = async (_c: Context<AppEnv>, next: Next) => next();

vi.mock("../../accounts", () => ({
  accountsAuth: {
    requireAuth: () => pass,
    requireRole: () => pass,
    requirePermission: () => pass,
  },
}));

function createApp() {
  const app = new Hono<AppEnv>();
  registerBrainRoutes(app);
  return app;
}

function env(extra: Partial<Env> = {}): Env {
  return {
    DB: {} as D1Database,
    APP_ENV: "test",
    JWT_SECRET: "test",
    AUTH_PEPPER: "test",
    ...extra,
  };
}

function mockMcpFetch(toolName = "reels.feed", failureStatus?: number) {
  return vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { method: string };
    if (failureStatus) return new Response("upstream detail", { status: failureStatus });
    if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
    if (body.method === "initialize") {
      return new Response(JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        result: { protocolVersion: "2025-03-26", capabilities: {}, serverInfo: { name: "reels", version: "1" } },
      }), { headers: { "Content-Type": "application/json" } });
    }
    if (body.method === "tools/list") {
      return new Response(JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        result: { tools: [{ name: toolName, description: "Test tool", inputSchema: { type: "object" } }] },
      }), { headers: { "Content-Type": "application/json" } });
    }
    return new Response(JSON.stringify({
      jsonrpc: "2.0",
      id: 3,
      result: { content: [{ type: "text", text: "ok" }] },
    }), { headers: { "Content-Type": "application/json" } });
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AMAL BRAIN routes", () => {
  it("returns an empty server list when no MCP endpoint is configured", async () => {
    const response = await createApp().request("/api/v1/brain/tools", {
      headers: { Authorization: "Bearer caller-token" },
    }, env());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ servers: [] });
  });

  it("discovers tools from the configured MCP server", async () => {
    vi.stubGlobal("fetch", mockMcpFetch());
    const response = await createApp().request("/api/v1/brain/tools", {
      headers: { Authorization: "Bearer caller-token" },
    }, env({ REELS_MCP_URL: "https://reels.example.test/mcp" }));
    const body = await response.json() as { servers: Array<{ available: boolean; tools: Array<{ qualifiedName: string }> }> };
    expect(response.status).toBe(200);
    expect(body.servers[0].available).toBe(true);
    expect(body.servers[0].tools[0].qualifiedName).toBe("reels.feed");
  });

  it("rejects calls when no MCP tool is configured", async () => {
    const response = await createApp().request("/api/v1/brain/tools/call", {
      method: "POST",
      headers: { Authorization: "Bearer caller-token", "Content-Type": "application/json" },
      body: JSON.stringify({ tool: "reels.feed", arguments: {} }),
    }, env());
    expect(response.status).toBe(404);
  });

  it("forwards an authorized call to the configured server", async () => {
    const fetcher = mockMcpFetch();
    vi.stubGlobal("fetch", fetcher);
    const response = await createApp().request("/api/v1/brain/tools/call", {
      method: "POST",
      headers: { Authorization: "Bearer caller-token", "Content-Type": "application/json" },
      body: JSON.stringify({ tool: "reels.feed", arguments: { limit: 3 } }),
    }, env({ REELS_MCP_URL: "https://reels.example.test/mcp" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ result: { content: [{ type: "text", text: "ok" }] } });
    expect(fetcher.mock.calls.every(call => new Headers(call[1]?.headers).get("Authorization") === "Bearer caller-token")).toBe(true);
  });

  it("sanitizes upstream failures", async () => {
    vi.stubGlobal("fetch", mockMcpFetch("reels.feed", 503));
    const response = await createApp().request("/api/v1/brain/tools/call", {
      method: "POST",
      headers: { Authorization: "Bearer caller-token", "Content-Type": "application/json" },
      body: JSON.stringify({ tool: "reels.feed", arguments: {} }),
    }, env({ REELS_MCP_URL: "https://reels.example.test/mcp" }));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "The application capability could not be reached." });
  });

  it("rejects invalid tool-call payloads", async () => {
    const response = await createApp().request("/api/v1/brain/tools/call", {
      method: "POST",
      headers: { Authorization: "Bearer caller-token", "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: "https://untrusted.example.test", tool: "reels.feed" }),
    }, env());
    expect(response.status).toBe(400);
  });

  it("rejects requests without a bearer token", async () => {
    const response = await createApp().request("/api/v1/brain/tools", {}, env());
    expect(response.status).toBe(401);
  });
});
