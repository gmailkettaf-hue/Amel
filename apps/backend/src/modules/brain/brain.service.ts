import { McpHttpClient, McpTransportError, qualifyToolName, type McpToolDescriptor } from "./mcp-client";

export type BrainMcpServerConfig = {
  name: string;
  endpoint: string;
};

export type BrainServerStatus = {
  name: string;
  available: boolean;
  tools: McpToolDescriptor[];
};

export class BrainToolNotFoundError extends Error {
  constructor(tool: string) {
    super("Unknown Brain tool: " + tool);
    this.name = "BrainToolNotFoundError";
  }
}

/**
 * Coordinates explicitly configured MCP servers.
 * It never accepts server URLs from callers and never accesses application databases.
 */
export class BrainMcpGateway {
  private readonly servers: Array<{ name: string; client: McpHttpClient }>;

  constructor(
    configs: readonly BrainMcpServerConfig[],
    fetcher: typeof fetch = fetch,
  ) {
    const names = new Set<string>();
    this.servers = configs.map(config => {
      if (!/^[a-z][a-z0-9-]{1,31}$/.test(config.name)) {
        throw new TypeError("MCP server names must be lowercase identifiers.");
      }
      if (names.has(config.name)) throw new TypeError("Duplicate MCP server: " + config.name);
      names.add(config.name);
      return { name: config.name, client: new McpHttpClient(config.endpoint, fetcher) };
    });
  }

  async listTools(accessToken: string): Promise<BrainServerStatus[]> {
    return Promise.all(this.servers.map(async server => {
      try {
        const remoteTools = await server.client.listTools(accessToken);
        return {
          name: server.name,
          available: true,
          tools: remoteTools.map(tool => ({
            ...tool,
            server: server.name,
            qualifiedName: qualifyToolName(server.name, tool.name),
          })),
        };
      } catch {
        return { name: server.name, available: false, tools: [] };
      }
    }));
  }

  async callTool(
    accessToken: string,
    qualifiedName: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    const catalog = await this.listTools(accessToken);
    for (const serverStatus of catalog) {
      if (!qualifiedName.startsWith(serverStatus.name + ".")) continue;
      if (!serverStatus.available) {
        throw new McpTransportError("Configured MCP server is unavailable.");
      }
      const tool = serverStatus.tools.find(item => item.qualifiedName === qualifiedName);
      if (!tool) continue;
      const server = this.servers.find(item => item.name === serverStatus.name);
      if (!server) break;
      return server.client.callTool(accessToken, tool.name, args);
    }
    throw new BrainToolNotFoundError(qualifiedName);
  }
}
