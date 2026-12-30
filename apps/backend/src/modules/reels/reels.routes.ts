import { Hono } from "hono";
import type { AppEnv } from "../../types";
import { registerPublicReelsRoutes } from "./reels-public.routes";
import { registerReelPublishingRoutes } from "./reels-publishing.routes";
import { registerReelInteractionRoutes } from "./reels-interactions.routes";
import { registerReelModerationRoutes } from "./reels-moderation.routes";
export function registerReelsRoutes(app:Hono<AppEnv>){
 registerPublicReelsRoutes(app);
 registerReelPublishingRoutes(app);
 registerReelInteractionRoutes(app);
 registerReelModerationRoutes(app);
}
