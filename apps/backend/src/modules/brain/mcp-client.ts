import { z } from "zod";

export const BRAIN_MCP_PROTOCOL_VERSION = "2025-03-26";

const rpcResponseSchema = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  result: z.unknown().optional(),
  error: z.object({ code: z.number(), message: z.string() }).optional(),
}).passthrough();

const toolSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  inputSchema: z.record(z.unknown()).optional(),
}).passthrough();

const toolsListSchema = z.object({ tools: z.array(toolSchema) }).passthrough();

export type McpToolDescriptor = z.infer<typeof toolSchema> & {
  server: string;
  qualifiedName: string;
};

export class McpTransportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "McpTransportError";
  }
}

function assertSecureEndpoint(endpoint: string): URL {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    throw new TypeError("MCP endpoint must be an absolute URL.");
  }
  if (url.protocol !== "https:") {
    throw new TypeError("MCP endpoints must use HTTPS.");
  }
  if (url.username || url.password || url.hash) {
    throw new TypeError("MCP endpoint must not contain credentials or a fragment.");
  }
  return url;
}

/** Stateless Streamable HTTP client. The owning MCP server remains responsible for authorization. */
export class McpHttpClient {
  private requestId = 0;
  private readonly endpoint: URL;

  constructor(
    endpoint: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {
    this.endpoint = assertSecureEndpoint(endpoint);
  }

  private async rpc<T>(
    accessToken: string,
    method: string,
    params?: unknown,
    protocolVersion?: string,
    notification = false,
  ): Promise<T | undefined> {
    const id = notification ? undefined : ++this.requestId;
    const headers = new Headers({
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
      Authorization: "Bearer " + accessToken,
    });
    if (protocolVersion) headers.set("MCP-Protocol-Version", protocolVersion);

    let response: Response;
    try {
      response = await this.fetcher(this.endpoint.toString(), {
        method: "POST",
        headers,
        redirect: "error",
        body: JSON.stringify({
          jsonrpc: "2.0",
          ...(id === undefined ? {} : { id }),
          method,
          ...(params === undefined ? {} : { params }),
        }),
      });
    } catch {
      throw new McpTransportError("MCP server request failed.");
    }

    if (notification && response.status === 202) return undefined;
    if (!response.ok) throw new McpTransportError("MCP server returned HTTP " + response.status + ".");

    let raw: unknown;
    try {
      raw = await response.json();
    } catch {
      throw new McpTransportError("MCP server returned an invalid JSON response.");
    }
    const parsed = rpcResponseSchema.safeParse(raw);
    if (!parsed.success) throw new McpTransportError("MCP server returned an invalid JSON-RPC response.");
    if (parsed.data.id !== id) throw new McpTransportError("MCP server returned a mismatched JSON-RPC response ID.");
    if (parsed.data.error) throw new McpTransportError(parsed.data.error.message);
    return parsed.data.result as T | undefined;
  }

  private async initialize(accessToken: string): Promise<string> {
    const result = await this.rpc<{
      protocolVersion?: string;
      capabilities?: unknown;
      serverInfo?: unknown;
    }>(accessToken, "initialize", {
      protocolVersion: BRAIN_MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: "amal-brain", version: "0.1.0" },
    });
    const version = result?.protocolVersion ?? BRAIN_MCP_PROTOCOL_VERSION;
    await this.rpc(accessToken, "notifications/initialized", undefined, version, true);
    return version;
  }

  async listTools(accessToken: string): Promise<z.infer<typeof toolSchema>[]> {
    const version = await this.initialize(accessToken);
    const result = await this.rpc<unknown>(accessToken, "tools/list", {}, version);
    const parsed = toolsListSchema.safeParse(result);
    if (!parsed.success) throw new McpTransportError("MCP server returned an invalid tools catalog.");
    return parsed.data.tools;
  }

  async callTool(accessToken: string, name: string, args: Record<string, unknown>): Promise<unknown> {
    const version = await this.initialize(accessToken);
    return this.rpc(accessToken, "tools/call", { name, arguments: args }, version);
  }
}

export function qualifyToolName(server: string, toolName: string): string {
  return toolName.startsWith(server + ".") ? toolName : server + "." + toolName;
}
