import { Hono } from "hono";
import type { AppEnv } from "../../types";
import { registerAdminOperationsRoutes } from "./admin-operations.routes";
import { registerAdminAccountRoutes } from "./admin-accounts.routes";
import { registerAdminModerationRoutes } from "./admin-moderation.routes";
import { registerAdminAdvertisingRoutes } from "./admin-advertising.routes";
export function registerAdminRoutes(app: Hono<AppEnv>) {
 registerAdminOperationsRoutes(app);
 registerAdminAccountRoutes(app);
 registerAdminModerationRoutes(app);
 registerAdminAdvertisingRoutes(app);
}
