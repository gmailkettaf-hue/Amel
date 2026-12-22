import { Hono } from "hono";
import { z } from "zod";
import { accountsAuth } from "../accounts";
import { validateInput } from "../../http";
import { BrainMcpGateway, BrainToolNotFoundError } from "./brain.service";
import type { AppEnv } from "../../types";

const emptyInputSchema = z.object({}).strict();
const callToolSchema = z.object({
  tool: z.string().min(1).max(128),
  arguments: z.record(z.unknown()).default({}),
}).strict();

function gatewayFromEnvironment(endpoint?: string): BrainMcpGateway {
  return new BrainMcpGateway(endpoint ? [{ name: "reels", endpoint }] : []);
}

function accessToken(authorization: string | undefined): string | null {
  const match = authorization?.match(/^Bearer\s+(.+)$/i);
  return match?.[1] ?? null;
}

export function registerBrainRoutes(app: Hono<AppEnv>) {
  const auth = accountsAuth.requireAuth();
  const roles = accountsAuth.requireRole(["customer", "artisan", "admin", "super_admin"]);
  const permission = accountsAuth.requirePermission("accounts:read:self");

  app.get(
    "/api/v1/brain/tools",
    auth,
    roles,
    permission,
    validateInput(emptyInputSchema, "none"),
    async c => {
      const token = accessToken(c.req.header("Authorization"));
      if (!token) return c.json({ error: "Bearer authentication is required." }, 401);
      const gateway = gatewayFromEnvironment(c.env.REELS_MCP_URL);
      const servers = await gateway.listTools(token);
      return c.json({
        servers: servers.map(server => ({
          name: server.name,
          available: server.available,
          tools: server.tools,
        })),
      });
    },
  );

  app.post(
    "/api/v1/brain/tools/call",
    auth,
    roles,
    permission,
    validateInput(callToolSchema),
    async c => {
      const token = accessToken(c.req.header("Authorization"));
      if (!token) return c.json({ error: "Bearer authentication is required." }, 401);
      const input = c.get("validatedInput") as z.infer<typeof callToolSchema>;
      const gateway = gatewayFromEnvironment(c.env.REELS_MCP_URL);
      try {
        const result = await gateway.callTool(token, input.tool, input.arguments);
        return c.json({ result });
      } catch (error) {
        if (error instanceof BrainToolNotFoundError) {
          return c.json({ error: "Requested MCP tool is unavailable." }, 404);
        }
        return c.json({ error: "The application capability could not be reached." }, 502);
      }
    },
  );
}
