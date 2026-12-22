import { describe, expect, it, vi } from "vitest";
import { BrainMcpGateway, BrainToolNotFoundError } from "../brain.service";

function mcpFetch() {
  const calls: Array<{ method: string; authorization: string | null; protocol: string | null; redirect: RequestRedirect | undefined }> = [];
  const fetcher = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { id?: number; method: string };
    const headers = new Headers(init?.headers);
    calls.push({
      method: body.method,
      authorization: headers.get("Authorization"),
      protocol: headers.get("MCP-Protocol-Version"),
      redirect: init?.redirect,
    });
    if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
    if (body.method === "initialize") {
      return new Response(JSON.stringify({
        jsonrpc: "2.0",
        id: body.id,
        result: { protocolVersion: "2025-03-26", capabilities: {}, serverInfo: { name: "reels", version: "1" } },
      }), { headers: { "Content-Type": "application/json", "MCP-Protocol-Version": "2025-03-26" } });
    }
    if (body.method === "tools/list") {
      return new Response(JSON.stringify({
        jsonrpc: "2.0",
        id: body.id,
        result: { tools: [{ name: "reels.feed", description: "Read feed", inputSchema: { type: "object" } }] },
      }), { headers: { "Content-Type": "application/json" } });
    }
    return new Response(JSON.stringify({
      jsonrpc: "2.0",
      id: body.id,
      result: { content: [{ type: "text", text: "feed-result" }] },
    }), { headers: { "Content-Type": "application/json" } });
  });
  return { fetcher, calls };
}

describe("AMAL BRAIN MCP gateway", () => {
  it("discovers configured tools and qualifies them by owning application", async () => {
    const { fetcher } = mcpFetch();
    const gateway = new BrainMcpGateway([{ name: "reels", endpoint: "https://reels.example.test/api/v1/mcp/reels" }], fetcher);
    const servers = await gateway.listTools("user-token");

    expect(servers).toHaveLength(1);
    expect(servers[0].available).toBe(true);
    expect(servers[0].tools[0].qualifiedName).toBe("reels.feed");
  });

  it("forwards the caller bearer token to the owning MCP server", async () => {
    const { fetcher, calls } = mcpFetch();
    const gateway = new BrainMcpGateway([{ name: "reels", endpoint: "https://reels.example.test/api/v1/mcp/reels" }], fetcher);
    const result = await gateway.callTool("caller-token", "reels.feed", { limit: 5 });

    expect(result).toEqual({ content: [{ type: "text", text: "feed-result" }] });
    expect(calls.every(call => call.authorization === "Bearer caller-token")).toBe(true);
    expect(calls.every(call => call.redirect === "error")).toBe(true);
    expect(calls.map(call => call.method)).toEqual([
      "initialize", "notifications/initialized", "tools/list",
      "initialize", "notifications/initialized", "tools/call",
    ]);
  });

  it("fails closed for unknown tools", async () => {
    const { fetcher } = mcpFetch();
    const gateway = new BrainMcpGateway([{ name: "reels", endpoint: "https://reels.example.test/mcp" }], fetcher);
    await expect(gateway.callTool("token", "reels.delete", {})).rejects.toBeInstanceOf(BrainToolNotFoundError);
  });

  it("fails closed when an MCP server responds with a mismatched JSON-RPC ID", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      jsonrpc: "2.0",
      id: 999,
      result: { protocolVersion: "2025-03-26", capabilities: {}, serverInfo: { name: "reels", version: "1" } },
    }), { headers: { "Content-Type": "application/json" } }));
    const gateway = new BrainMcpGateway([{ name: "reels", endpoint: "https://reels.example.test/mcp" }], fetcher as typeof fetch);
    const servers = await gateway.listTools("token");
    expect(servers[0].available).toBe(false);
    expect(servers[0].tools).toEqual([]);
  });

  it("rejects insecure endpoints and duplicate server names", () => {
    expect(() => new BrainMcpGateway([{ name: "reels", endpoint: "http://reels.example.test/mcp" }])).toThrow(/HTTPS/);
    expect(() => new BrainMcpGateway([
      { name: "reels", endpoint: "https://one.example.test/mcp" },
      { name: "reels", endpoint: "https://two.example.test/mcp" },
    ])).toThrow(/Duplicate/);
  });

  it("reports unavailable servers without exposing transport details", async () => {
    const gateway = new BrainMcpGateway([{
      name: "reels",
      endpoint: "https://reels.example.test/mcp",
    }], vi.fn(async () => new Response("upstream secret", { status: 503 })) as typeof fetch);
    const result = await gateway.listTools("token");
    expect(result[0].available).toBe(false);
    expect(result[0].tools).toEqual([]);
  });
});
