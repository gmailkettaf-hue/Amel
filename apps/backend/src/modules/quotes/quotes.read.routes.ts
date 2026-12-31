import { Hono } from "hono";
import { NotFoundError } from "@amal/errors";
import { emptyInputSchema } from "@amal/schemas";
import { requireUlidParam, validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth } from "../accounts";
import { getArtisanPublicIdentities } from "../artisans";
import { getRequestForQuote } from "../requests";

export function registerQuoteReadRoutes(app: Hono<AppEnv>): void {
  app.get(
    "/api/v1/quotes/request/:requestId",
    accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer"]),
    accountsAuth.requirePermission("customers:profile:manage"),
    validateInput(emptyInputSchema, "none"),
    async c => {
      const request = await getRequestForQuote(c.env.DB, requireUlidParam(c, "requestId"));
      if (!request || request.customer_id !== c.get("auth").userId) throw new NotFoundError("Request not found");
      const rows = await c.env.DB.prepare(
        "SELECT id,artisan_id,amount,currency,description,estimated_days,status,created_at FROM quotes WHERE request_id=? ORDER BY created_at",
      ).bind(request.id).all<{
        id: string; artisan_id: string; amount: number; currency: string; description: string | null;
        estimated_days: number | null; status: string; created_at: number;
      }>();
      const identities = await getArtisanPublicIdentities(c.env.DB, rows.results.map(quote => quote.artisan_id));
      const quotes = rows.results.map(quote => {
        const identity = identities.get(quote.artisan_id);
        return { ...quote, artisan_name: identity?.displayName ?? null, artisan_commune: identity?.commune ?? null };
      });
      return c.json({ quotes });
    },
  );
}
