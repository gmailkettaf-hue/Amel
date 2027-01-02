import { Hono } from "hono";
import type { AppEnv } from "../../types";
import { registerAdvertisingCampaignRoutes } from "./advertising-campaign.routes";
import { registerAdvertisingAdminRoutes } from "./advertising-admin.routes";
import { registerAdvertisingTrackingRoutes } from "./advertising-tracking.routes";
import { registerAdvertisingAssetRoutes } from "./advertising-assets.routes";
export * from "./advertising.schemas";

export function registerAdvertisingRoutes(app: Hono<AppEnv>): void {
  const base = "/api/v1/advertising";
  registerAdvertisingCampaignRoutes(app, base);
  registerAdvertisingAdminRoutes(app, base);
  registerAdvertisingTrackingRoutes(app, base);
  registerAdvertisingAssetRoutes(app, base);
}
