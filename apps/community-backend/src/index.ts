import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { normalizeRequestId } from "./request-id";
import type { CommunityEnv } from "./community.types";
import { auth } from "./community.auth";
import { registerCommunityRoutes } from "./community.routes";
import { registerCommunityAdminRoutes } from "./community-admin.routes";

const app = new Hono<CommunityEnv>();

app.use("*", async (c, next) => {
  const requestId = normalizeRequestId(c.req.header("X-Request-Id"));
  c.set("requestId", requestId);
  c.header("X-Request-Id", requestId);
  await next();
});

app.use(
  "*",
  cors({
    origin: (origin: string, c: Context<CommunityEnv>) => {
      const allowed = (
        c.env.CORS_ALLOWED_ORIGINS ||
        "https://amal-core.pages.dev,https://amal-community.pages.dev"
      )
        .split(",")
        .map((value: string) => value.trim());

      return allowed.includes(origin) ? origin : undefined;
    },
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "X-Request-Id"],
    exposeHeaders: ["X-Request-Id"],
    maxAge: 86400,
  }),
);

app.use("*", async (c, next) => {
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  await next();
});

app.get("/health", (c) =>
  c.json({ ok: true, service: "amal-community-backend" }),
);

app.use("/api/v1/community/*", auth);

registerCommunityRoutes(app);
registerCommunityAdminRoutes(app);

export default app;
