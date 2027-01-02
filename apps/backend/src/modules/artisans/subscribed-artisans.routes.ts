import { Hono } from "hono";
import { emptyInputSchema } from "@amal/schemas";
import { listAccountSummaries } from "../accounts";
import { validateInput } from "../../http";
import type { AppEnv } from "../../types";

type ArtisanRow = {
  user_id: string;
  display_name: string;
  bio: string | null;
  commune: string;
  years_experience: number;
  is_available: number;
  is_showcase: number;
  offering_id: string;
  title: string;
  description: string | null;
  price_min: number | null;
  price_max: number | null;
  image_url: string | null;
};

/** Public showcase: paid monthly subscribers first; random approved artisans are a clearly labelled temporary fallback. */
export function registerSubscribedArtisansRoutes(app: Hono<AppEnv>) {
  app.get("/api/v1/artisans/subscribed", validateInput(emptyInputSchema, "none"), async c => {
    const requested = Number(c.req.query("limit") ?? 12);
    const limit = Number.isFinite(requested) ? Math.max(1, Math.min(20, Math.trunc(requested))) : 12;

    const select = `
      SELECT
        p.user_id,
        p.display_name,
        p.bio,
        p.commune,
        p.years_experience,
        p.is_available,
        p.is_showcase,
        offering.id AS offering_id,
        offering.title,
        offering.description,
        offering.price_min,
        offering.price_max,
        (
          SELECT media_url
          FROM artisan_portfolio_items portfolio
          WHERE portfolio.artisan_id = p.user_id
            AND portfolio.media_type = 'image'
            AND portfolio.status = 'active'
          ORDER BY portfolio.position ASC, portfolio.created_at DESC
          LIMIT 1
        ) AS image_url
      FROM artisan_profiles p
      JOIN artisan_service_offerings offering
        ON offering.artisan_id = p.user_id
       AND offering.is_active = 1
       AND offering.id = (
         SELECT chosen.id
         FROM artisan_service_offerings chosen
         WHERE chosen.artisan_id = p.user_id AND chosen.is_active = 1
         ORDER BY chosen.created_at DESC, chosen.id DESC
         LIMIT 1
       )
      WHERE p.approval_status = 'approved'
        AND (p.is_available = 1 OR p.is_showcase = 1)
    `;

    const paid = await c.env.DB.prepare(`
      ${select}
        AND EXISTS (
          SELECT 1
          FROM artisan_subscriptions subscription
          WHERE subscription.artisan_id = p.user_id
            AND subscription.status = 'active'
            AND subscription.billing_interval = 'month'
            AND julianday(subscription.current_period_ends_at) > julianday('now')
        )
      ORDER BY
        (SELECT MAX(subscription.updated_at)
         FROM artisan_subscriptions subscription
         WHERE subscription.artisan_id = p.user_id
           AND subscription.status = 'active'
           AND subscription.billing_interval = 'month') DESC,
        p.display_name COLLATE NOCASE ASC
      LIMIT ?
    `).bind(limit).all<ArtisanRow>();

    const paidRows = paid.results;
    const candidateRows = paidRows.length > 0
      ? paidRows
      : (await c.env.DB.prepare(`
          ${select}
          ORDER BY RANDOM()
          LIMIT ?
        `).bind(limit).all<ArtisanRow>()).results;

    // Accounts owns users/status. Resolve active accounts through its public module API.
    const accounts = await listAccountSummaries(c.env.DB, candidateRows.map(row => row.user_id));
    const activeIds = new Set(accounts.filter(account => account.status === "active").map(account => account.id));
    const items = candidateRows.filter(row => activeIds.has(row.user_id));

    return c.json({
      mode: paidRows.length > 0 ? "subscribed" : "showcase",
      items,
    });
  });
}
