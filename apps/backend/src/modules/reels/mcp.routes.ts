import { Hono, type Context } from "hono";
import { z } from "zod";
import { ForbiddenError } from "@amal/errors";
import { accountsAuth, getAccountById } from "../accounts";

import { getArtisanProfile } from "../artisans";
import type { AppEnv } from "../../types";
import { ReelsService } from "./services/reels.service";
import { validateInput } from "../../http";

export const reelsMcpProtocolVersions = ["2025-03-26", "2025-06-18", "2025-11-25"] as const;
const feedInput = z.object({
  cursor: z.string().regex(/^[0-9]{1,16}:[0-9A-HJKMNP-TV-Z]{26}$/).optional(),
  limit: z.number().int().min(1).max(30).default(12),
}).strict();
const idInput = z.object({ id: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/) }).strict();

type JsonRpcId = string | number | null;
type JsonRpcRequest = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: unknown };
const mcpRequestSchema = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string().min(1),
  params: z.unknown().optional(),
}).strict();
const service = (c: Context<AppEnv>) => new ReelsService(c.env.DB);
const rpcError = (id: JsonRpcId, code: number, message: string) =>
  ({ jsonrpc: "2.0", id, error: { code, message } });
const rpcResult = (id: JsonRpcId, result: unknown) => ({ jsonrpc: "2.0", id, result });
const toolResult = (value: unknown) => ({
  content: [{ type: "text", text: JSON.stringify(value) }],
});
const toolError = (message: string) => ({
  content: [{ type: "text", text: message }],
  isError: true,
});
export const reelsMcpTools = [
  {
    name: "reels.feed",
    description: "Read the public Reels feed using cursor pagination.",
    inputSchema: { type: "object", properties: { cursor: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 30, default: 12 } }, additionalProperties: false },
  },
  {
    name: "reels.get",
    description: "Read one currently distributable public Reel by ID.",
    inputSchema: { type: "object", properties: { id: { type: "string", pattern: "^[0-9A-HJKMNP-TV-Z]{26}$" } }, required: ["id"], additionalProperties: false },
  },
  {
    name: "reels.library",
    description: "List the authenticated artisan's own Reels library.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
] as const;

async function callTool(c: Context<AppEnv>, name: string, rawArgs: unknown) {
  if (!rawArgs || typeof rawArgs !== "object" || Array.isArray(rawArgs)) return toolError("Tool arguments must be an object.");
  if (name === "reels.feed") {
    const parsed = feedInput.safeParse(rawArgs);
    if (!parsed.success) return toolError("Invalid feed arguments.");
    const { cursor, limit } = parsed.data;
    const parts = cursor?.split(":");
    const rows = await service(c).getFeed(parts ? { publishedAt: Number(parts[0]), id: parts[1] } : undefined, limit + 1);
    const hasMore = rows.length > limit, items = hasMore ? rows.slice(0, limit) : rows;
    const last = items[items.length - 1] as Record<string, unknown> | undefined;
    return toolResult({ items, nextCursor: hasMore && last ? String(last.published_at) + ":" + String(last.reel_id) : null });
  }
  if (name === "reels.get") {
    const parsed = idInput.safeParse(rawArgs);
    if (!parsed.success) return toolError("A valid Reel ID is required.");
    const reel = await service(c).getPublic(parsed.data.id);
    return reel ? toolResult({ reel }) : toolError("Reel not found.");
  }
  if (name === "reels.library") {
    const account = await getAccountById(c.env.DB, c.get("auth").userId);
    if (!account || account.user.status !== "active" || !account.roles.includes("artisan")) return toolError("An active artisan account is required.");
    if (!await getArtisanProfile(c.env.DB, account.user.id)) return toolError("An artisan profile is required.");
    return toolResult({ items: await service(c).listOwnerLibrary("artisan", account.user.id) });
  }
  return toolError("Unknown Reels tool.");
}

export function registerReelsMcpRoutes(app: Hono<AppEnv>) {
  app.post("/api/v1/mcp/reels", accountsAuth.requireAuth(), accountsAuth.requireRole(["customer", "artisan", "admin", "super_admin"]), accountsAuth.requirePermission("accounts:read:self"), validateInput(mcpRequestSchema), async (c) => {
    const account = await getAccountById(c.env.DB, c.get("auth").userId);
    if (!account || account.user.status !== "active") throw new ForbiddenError("Active account required.");
    const contentType = c.req.header("Content-Type") ?? "";
    if (!contentType.toLowerCase().includes("application/json")) return c.json(rpcError(null, -32600, "Content-Type must be application/json."), 415);
    const accept = c.req.header("Accept") ?? "";
    if (!accept.includes("application/json") || !accept.includes("text/event-stream")) return c.json(rpcError(null, -32600, "Accept must include application/json and text/event-stream."), 406);
    const body = c.get("validatedInput") as JsonRpcRequest;
    const id = typeof body.id === "string" || typeof body.id === "number" ? body.id : null;
    const hasId = body.id !== undefined;
    if (body.method !== "initialize") {
      const protocol = c.req.header("MCP-Protocol-Version");
      if (!protocol || !(reelsMcpProtocolVersions as readonly string[]).includes(protocol)) return c.json(rpcError(id, -32600, "A supported MCP-Protocol-Version header is required after initialization."), 400);
      c.header("MCP-Protocol-Version", protocol);
    }
    if (body.method === "notifications/initialized" && !hasId) return c.body(null, 202);
    if (!hasId || (typeof body.id !== "string" && typeof body.id !== "number" && body.id !== null)) return c.json(rpcError(null, -32600, "A valid JSON-RPC request ID is required."), 400);
    if (body.method === "ping") return c.json(rpcResult(id, {}));
    if (body.method === "initialize") {
      const params = body.params && typeof body.params === "object" ? body.params as Record<string, unknown> : {};
      const requested = params.protocolVersion;
      const version = typeof requested === "string" && (reelsMcpProtocolVersions as readonly string[]).includes(requested) ? requested : reelsMcpProtocolVersions[0];
      c.header("MCP-Protocol-Version", version);
      return c.json(rpcResult(id, {
        protocolVersion: version,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "amal-reels", version: "1.0.0" },
        instructions: "Reels tools are read-only and scoped to Reels services. Media upload, processing, and playback are not enabled.",
      }));
    }
    if (body.method === "tools/list") return c.json(rpcResult(id, { tools: reelsMcpTools }));
    if (body.method === "tools/call") {
      const params = body.params && typeof body.params === "object" ? body.params as Record<string, unknown> : {};
      if (typeof params.name !== "string") return c.json(rpcError(id, -32602, "Tool name is required."));
      try {
        const result = await callTool(c, params.name, params.arguments ?? {});
        return c.json(rpcResult(id, result));
      } catch {
        return c.json(rpcResult(id, toolError("Tool execution failed.")));
      }
    }
    return c.json(rpcError(id, -32601, "Method not found."));
  });
  app.get("/api/v1/mcp/reels", c => c.body(null, 405, { Allow: "POST" }));
}
