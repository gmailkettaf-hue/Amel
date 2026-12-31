import { Hono } from "hono";
import type { AppEnv } from "../../types";
import { registerQuoteSubmissionRoutes } from "./quotes.submit.routes";
import { registerQuoteReadRoutes } from "./quotes.read.routes";
import { registerQuoteDecisionRoutes } from "./quotes.decision.routes";

export function registerQuoteRoutes(app: Hono<AppEnv>): void {
  registerQuoteSubmissionRoutes(app);
  registerQuoteReadRoutes(app);
  registerQuoteDecisionRoutes(app);
}
