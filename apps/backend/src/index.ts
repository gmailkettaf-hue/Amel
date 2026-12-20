import { Hono } from "hono";
import { corsWhitelist, installErrorHandler, securityHeaders } from "./http";
import { runMaintenance } from "./maintenance";
import type { Env } from "./types";

export const app = new Hono<{ Bindings: Env }>();
app.use("*", securityHeaders);
app.use("*", corsWhitelist);
installErrorHandler(app);

app.get("/health", (c) => c.json({ ok: true, service: "amal-backend" }));
app.get("/api/v1", (c) => c.json({ name: "AMAL API", version: "v1" }));

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runMaintenance(env.DB));
  },
};
