import { afterEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { registerBrainRoutes } from "../brain.routes";
import { installErrorHandler } from "../../../http";
import type { AppEnv, Env } from "../../../types";
import { signAccessToken } from "../../accounts/services/crypto";

const workerEnv: Env = {
  DB: {} as D1Database,
  APP_ENV: "test",
  JWT_SECRET: "brain-tests-secret-with-at-least-32-characters",
  AUTH_PEPPER: "brain-tests-pepper-with-at-least-32-characters",
};

async function authToken() {
  const signed = await signAccessToken("01ARZ3NDEKTSV4RRFFQ69G5FAV", ["customer"], workerEnv.JWT_SECRET);
  return signed.token;
}

function createApp() {
  const app = new Hono<AppEnv>();
  installErrorHandler(app);
  registerBrainRoutes(app);
  return app;
}

function mockMcpFetch(toolName = "reels.feed", failureStatus?: number) {
  return vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { id?: string | number; method: string };
    if (failureStatus) return new Response("upstream detail", { status: failureStatus });
    if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
    if (body.method === "initialize") {
      return new Response(JSON.stringify({
        jsonrpc: "2.0",
        id: body.id,
        result: { protocolVersion: "2025-03-26", capabilities: {}, serverInfo: { name: "reels", version: "1" } },
      }), { headers: { "Content-Type": "application/json" } });
    }
    if (body.method === "tools/list") {
      return new Response(JSON.stringify({
        jsonrpc: "2.0",
        id: body.id,
        result: { tools: [{ name: toolName, description: "Test tool", inputSchema: { type: "object" } }] },
      }), { headers: { "Content-Type": "application/json" } });
    }
    return new Response(JSON.stringify({
      jsonrpc: "2.0",
      id: body.id,
      result: { content: [{ type: "text", text: "ok" }] },
    }), { headers: { "Content-Type": "application/json" } });
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AMAL BRAIN routes", () => {
  it("returns an empty server list when no MCP endpoint is configured", async () => {
    const token = await authToken();
    const response = await createApp().request("/api/v1/brain/tools", {
      headers: { Authorization: "Bearer " + token },
    }, workerEnv);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ servers: [] });
  });

  it("discovers tools from the configured MCP server", async () => {
    vi.stubGlobal("fetch", mockMcpFetch());
    const token = await authToken();
    const response = await createApp().request("/api/v1/brain/tools", {
      headers: { Authorization: "Bearer " + token },
    }, { ...workerEnv, REELS_MCP_URL: "https://reels.example.test/mcp" });
    const body = await response.json() as { servers: Array<{ available: boolean; tools: Array<{ qualifiedName: string }> }> };
    expect(response.status).toBe(200);
    expect(body.servers[0].available).toBe(true);
    expect(body.servers[0].tools[0].qualifiedName).toBe("reels.feed");
  });

  it("rejects calls when no MCP tool is configured", async () => {
    const token = await authToken();
    const response = await createApp().request("/api/v1/brain/tools/call", {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ tool: "reels.feed", arguments: {} }),
    }, workerEnv);
    expect(response.status).toBe(404);
  });

  it("forwards an authorized call to the configured server", async () => {
    const fetcher = mockMcpFetch();
    vi.stubGlobal("fetch", fetcher);
    const token = await authToken();
    const response = await createApp().request("/api/v1/brain/tools/call", {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ tool: "reels.feed", arguments: { limit: 3 } }),
    }, { ...workerEnv, REELS_MCP_URL: "https://reels.example.test/mcp" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ result: { content: [{ type: "text", text: "ok" }] } });
    expect(fetcher.mock.calls.every(call => new Headers(call[1]?.headers).get("Authorization") === "Bearer " + token)).toBe(true);
  });

  it("sanitizes upstream failures", async () => {
    vi.stubGlobal("fetch", mockMcpFetch("reels.feed", 503));
    const token = await authToken();
    const response = await createApp().request("/api/v1/brain/tools/call", {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ tool: "reels.feed", arguments: {} }),
    }, { ...workerEnv, REELS_MCP_URL: "https://reels.example.test/mcp" });
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "The application capability could not be reached." });
  });

  it("rejects invalid tool-call payloads", async () => {
    const token = await authToken();
    const response = await createApp().request("/api/v1/brain/tools/call", {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: "https://untrusted.example.test", tool: "reels.feed" }),
    }, workerEnv);
    expect(response.status).toBe(422);
  });

  it("rejects requests without a bearer token", async () => {
    const response = await createApp().request("/api/v1/brain/tools", {}, workerEnv);
    expect(response.status).toBe(401);
  });
});
