import { Hono } from "hono";
import { registerAuth } from "@amal/auth";
import { accountsAuth, registerAccountsRoutes, runAccountsMaintenance } from "./modules/accounts";
import { registerCatalogRoutes, runCatalogSearchMaintenance } from "./modules/catalog";
import { registerCustomerRoutes } from "./modules/customers";
import { registerArtisanRoutes } from "./modules/artisans";
import { registerReelsRoutes, registerR2ReelsRoutes, registerR2ReelManagementRoutes } from "./modules/reels";
import { registerAdvertisingRoutes } from "./modules/advertising";
import { registerRequestRoutes } from "./modules/requests";
import { registerJobsRoutes, runJobsMaintenance } from "./modules/jobs";
import { registerQuoteRoutes } from "./modules/quotes";
import { registerServiceRoutes } from "./modules/services";
import { registerReviewRoutes } from "./modules/reviews";
import { registerMessagingRoutes } from "./modules/messaging";
import { registerSupportRoutes } from "./modules/support";
import { registerNotificationRoutes, consumeOutboxNotifications } from "./modules/notifications";
import { registerAdminRoutes } from "./modules/admin";
import { registerOrganizationRoutes, registerOrganizationWorkspaceRoutes } from "./modules/organizations";
import { registerPaddleRoutes } from "./modules/billing";
import { corsWhitelist, installErrorHandler, requestIdMiddleware, securityHeaders } from "./http";
import { runMaintenance } from "./maintenance";
import type { AppEnv, Env } from "./types";

registerAuth(accountsAuth);
export const app = new Hono<AppEnv>();
app.use("*", requestIdMiddleware);
app.use("*", securityHeaders);
app.use("*", corsWhitelist);
installErrorHandler(app);
app.get("/health", c => c.json({ ok: true, service: "amal-backend" }));
app.get("/api/v1", c => c.json({ name: "AMAL API", version: "v1" }));
registerAccountsRoutes(app);
registerCatalogRoutes(app);
registerCustomerRoutes(app);
registerArtisanRoutes(app);
registerReelsRoutes(app);
registerR2ReelsRoutes(app);
registerR2ReelManagementRoutes(app);
registerAdvertisingRoutes(app);
registerRequestRoutes(app);
registerJobsRoutes(app);
registerQuoteRoutes(app);
registerServiceRoutes(app);
registerReviewRoutes(app);
registerMessagingRoutes(app);
registerSupportRoutes(app);
registerNotificationRoutes(app);
registerAdminRoutes(app);
registerOrganizationRoutes(app);
registerOrganizationWorkspaceRoutes(app);
registerPaddleRoutes(app);

export default {
  fetch: app.fetch,
  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext) {
    if (event.cron === "0 3 * * *") {
      ctx.waitUntil(runCatalogSearchMaintenance(env.DB));
      return;
    }
    ctx.waitUntil(Promise.all([
      runMaintenance(env.DB),
      runJobsMaintenance(env.DB),
      runAccountsMaintenance(env.DB),
      consumeOutboxNotifications(env.DB),
    ]).then(() => undefined));
  },
};
