import { Hono } from "hono";
import { emptyInputSchema } from "@amal/schemas";
import { validateInput } from "../../http";
import type { AppEnv } from "../../types";

/** Public, read-only showcase of approved artisans with a currently paid monthly subscription. */
export function registerSubscribedArtisansRoutes(app: Hono<AppEnv>) {
  app.get("/api/v1/artisans/subscribed", validateInput(emptyInputSchema, "none"), async c => {
    const requested = Number(c.req.query("limit") ?? 12);
    const limit = Number.isFinite(requested) ? Math.max(1, Math.min(20, Math.trunc(requested))) : 12;
    const result = await c.env.DB.prepare(`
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
      JOIN users u ON u.id = p.user_id
      JOIN artisan_service_offerings offering
        ON offering.artisan_id = p.user_id AND offering.is_active = 1
      WHERE u.status = 'active'
        AND p.approval_status = 'approved'
        AND (p.is_available = 1 OR p.is_showcase = 1)
        AND EXISTS (
          SELECT 1
          FROM artisan_subscriptions subscription
          WHERE subscription.artisan_id = p.user_id
            AND subscription.status = 'active'
            AND subscription.billing_interval = 'month'
            AND julianday(subscription.current_period_ends_at) > julianday('now')
        )
      GROUP BY p.user_id
      ORDER BY
        (SELECT MAX(subscription.updated_at)
         FROM artisan_subscriptions subscription
         WHERE subscription.artisan_id = p.user_id AND subscription.status = 'active') DESC,
        p.display_name COLLATE NOCASE ASC
      LIMIT ?
    `).bind(limit).all();
    return c.json({ items: result.results });
  });
}
