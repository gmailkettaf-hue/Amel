import { Hono, type Context } from "hono";
import { z } from "zod";
import { ForbiddenError, NotFoundError } from "@amal/errors";
import { emptyInputSchema } from "@amal/schemas";
import { ArtisanPortfolioService } from "./services/portfolio.service";
import { validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth, getAccountById } from "../accounts";

const commentSchema = z.object({ body: z.string().trim().min(1).max(1000) }).strict();
const moderationSchema = z.object({
  action: z.enum(["hide", "restore", "delete"]),
  reason: z.string().trim().max(500).optional(),
}).strict();
const itemUpdateSchema = z.object({
  position: z.number().int().min(0).max(100).optional(),
  status: z.enum(["active", "hidden"]).optional(),
}).strict().refine(value => value.position !== undefined || value.status !== undefined, {
  message: "At least one portfolio field must be updated",
});

function itemId(c: Context<AppEnv>) {
  const id = c.req.param("itemId") ?? "";
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(id)) throw new NotFoundError("Portfolio item not found");
  return id;
}

async function activeAccount(c: Context<AppEnv>) {
  const account = await getAccountById(c.env.DB, c.get("auth").userId);
  if (!account || account.user.status !== "active") throw new ForbiddenError("Active account required");
  return account;
}

async function assertPublicItem(c: Context<AppEnv>, id: string) {
  const item = await c.env.DB.prepare(`
    SELECT i.id,i.artisan_id,i.like_count,i.comment_count
    FROM artisan_portfolio_items i
    JOIN artisan_profiles p ON p.user_id=i.artisan_id
    WHERE i.id=? AND i.status='active'
      AND p.approval_status='approved' AND (p.is_available=1 OR p.is_showcase=1)
    LIMIT 1
  `).bind(id).first<{ id: string; artisan_id: string; like_count: number; comment_count: number }>();
  if (!item) throw new NotFoundError("Portfolio item not found");
  const artisanAccount = await getAccountById(c.env.DB, item.artisan_id);
  if (!artisanAccount || artisanAccount.user.status !== "active") throw new NotFoundError("Portfolio item not found");
  return item;
}

export function registerArtisanPortfolioRoutes(app: Hono<AppEnv>) {
  const auth = accountsAuth.requireAuth();
  const roles = accountsAuth.requireRole(["customer", "artisan", "admin", "super_admin"]);
  const interact = accountsAuth.requirePermission("artisans:portfolio:interact");
  const artisanRole = accountsAuth.requireRole(["artisan"]);
  const manageProfile = accountsAuth.requirePermission("artisans:profile:manage");
  const adminRole = accountsAuth.requireRole(["admin", "super_admin"]);
  const moderate = accountsAuth.requirePermission("admin:moderation:manage");

  app.get("/api/v1/artisans/me/portfolio", auth, artisanRole, manageProfile, validateInput(emptyInputSchema, "none"), async c => {
    const user = await activeAccount(c);
    const result = await c.env.DB.prepare(`
      SELECT id,artisan_id,media_type,media_url,position,status,like_count,comment_count,created_at
      FROM artisan_portfolio_items WHERE artisan_id=? AND status!='deleted'
      ORDER BY position ASC,created_at ASC LIMIT 100
    `).bind(user.user.id).all();
    return c.json({ items: result.results });
  });

  app.get("/api/v1/artisans/:id/portfolio", validateInput(emptyInputSchema, "none"), async c => {
    const artisanId = c.req.param("id") ?? "";
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(artisanId)) throw new NotFoundError("Artisan not found");
    const profile = await c.env.DB.prepare(`
      SELECT p.user_id FROM artisan_profiles p
      WHERE p.user_id=? AND p.approval_status='approved'
        AND (p.is_available=1 OR p.is_showcase=1) LIMIT 1
    `).bind(artisanId).first<{ user_id: string }>();
    const artisanAccount = await getAccountById(c.env.DB, artisanId);
    if (!profile || !artisanAccount || artisanAccount.user.status !== "active") throw new NotFoundError("Artisan not found");
    const result = await c.env.DB.prepare(`
      SELECT id,artisan_id,media_type,media_url,position,like_count,comment_count,created_at
      FROM artisan_portfolio_items WHERE artisan_id=? AND status='active'
      ORDER BY position ASC,created_at ASC LIMIT 50
    `).bind(artisanId).all();
    return c.json({ items: result.results });
  });

  app.get("/api/v1/artisans/:id/followers/count", validateInput(emptyInputSchema, "none"), async c => {
    const artisanId = c.req.param("id") ?? "";
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(artisanId)) throw new NotFoundError("Artisan not found");
    const profile = await c.env.DB.prepare("SELECT user_id FROM artisan_profiles WHERE user_id=? AND approval_status='approved' AND (is_available=1 OR is_showcase=1) LIMIT 1")
      .bind(artisanId).first<{ user_id: string }>();
    const account = profile ? await getAccountById(c.env.DB, artisanId) : null;
    if (!profile || !account || account.user.status !== "active") throw new NotFoundError("Artisan not found");
    const result = await c.env.DB.prepare("SELECT COUNT(*) AS count FROM reel_follows WHERE publisher_type='artisan' AND publisher_id=?")
      .bind(artisanId).first<{ count: number }>();
    return c.json({ count: result?.count ?? 0 });
  });

  app.get("/api/v1/artisans/portfolio/likes/me", auth, roles, interact, validateInput(emptyInputSchema, "none"), async c => {
    const user = await activeAccount(c);
    const result = await c.env.DB.prepare("SELECT item_id FROM artisan_portfolio_likes WHERE user_id=?")
      .bind(user.user.id).all<{ item_id: string }>();
    return c.json({ itemIds: result.results.map(row => row.item_id) });
  });

  app.post("/api/v1/artisans/portfolio/:itemId/like", auth, roles, interact, validateInput(emptyInputSchema, "none"), async c => {
    const user = await activeAccount(c);
    const id = itemId(c);
    await assertPublicItem(c, id);
    const changed = await ArtisanPortfolioService.like(c.env.DB, id, user.user.id);
    return c.json({ liked: true, changed });
  });

  app.delete("/api/v1/artisans/portfolio/:itemId/like", auth, roles, interact, validateInput(emptyInputSchema, "none"), async c => {
    const user = await activeAccount(c);
    const id = itemId(c);
    const changed = await ArtisanPortfolioService.unlike(c.env.DB, id, user.user.id);
    return c.json({ liked: false, changed });
  });

  app.get("/api/v1/artisans/portfolio/:itemId/comments", validateInput(emptyInputSchema, "none"), async c => {
    const item = await assertPublicItem(c, itemId(c));
    const result = await c.env.DB.prepare(`
      SELECT c.id,c.user_id,c.body,c.created_at
      FROM artisan_portfolio_comments c
      WHERE c.item_id=? AND c.status='visible'
      ORDER BY c.created_at DESC LIMIT 50
    `).bind(item.id).all<{ id: string; user_id: string; body: string; created_at: number }>();
    const comments = await Promise.all(result.results.map(async comment => {
      const account = await getAccountById(c.env.DB, comment.user_id);
      return account?.user.status === "active" ? { ...comment, display_name: account.user.display_name } : null;
    }));
    return c.json({ comments: comments.filter(Boolean) });
  });

  app.post("/api/v1/artisans/portfolio/:itemId/comments", auth, roles, interact, validateInput(commentSchema), async c => {
    const user = await activeAccount(c);
    const item = await assertPublicItem(c, itemId(c));
    const { body } = c.get("validatedInput") as z.infer<typeof commentSchema>;
    const id = await ArtisanPortfolioService.addComment(c.env.DB, item.id, user.user.id, body);
    return c.json({ id }, 201);
  });

  app.delete("/api/v1/artisans/portfolio/comments/:commentId", auth, roles, interact, validateInput(emptyInputSchema, "none"), async c => {
    const user = await activeAccount(c);
    const commentId = c.req.param("commentId") ?? "";
    const deleted = await ArtisanPortfolioService.deleteOwnComment(c.env.DB, commentId, user.user.id);
    return c.json({ deleted });
  });

  app.patch("/api/v1/artisans/me/portfolio/:itemId", auth, artisanRole, manageProfile, validateInput(itemUpdateSchema), async c => {
    const user = await activeAccount(c);
    const id = itemId(c);
    const input = c.get("validatedInput") as z.infer<typeof itemUpdateSchema>;
    const fields: string[] = [];
    const values: (string | number)[] = [];
    if (input.position !== undefined) { fields.push("position=?"); values.push(input.position); }
    if (input.status !== undefined) { fields.push("status=?"); values.push(input.status); }
    fields.push("updated_at=?"); values.push(Date.now(), id, user.user.id);
    const result = await c.env.DB.prepare(
      "UPDATE artisan_portfolio_items SET " + fields.join(",") + " WHERE id=? AND artisan_id=? AND status!='deleted'",
    ).bind(...values).run();
    if (result.meta.changes !== 1) throw new NotFoundError("Portfolio item not found");
    return c.json({ id, updated: true });
  });

  app.delete("/api/v1/artisans/me/portfolio/:itemId", auth, artisanRole, manageProfile, validateInput(emptyInputSchema, "none"), async c => {
    const user = await activeAccount(c);
    const id = itemId(c);
    const result = await c.env.DB.prepare(
      "UPDATE artisan_portfolio_items SET status='deleted',updated_at=? WHERE id=? AND artisan_id=? AND status!='deleted'",
    ).bind(Date.now(), id, user.user.id).run();
    if (result.meta.changes !== 1) throw new NotFoundError("Portfolio item not found");
    return c.json({ id, deleted: true });
  });

  app.get("/api/v1/admin/artisan-portfolio/comments", auth, adminRole, moderate, validateInput(emptyInputSchema, "none"), async c => {
    const result = await c.env.DB.prepare(`
      SELECT c.id,c.item_id,c.user_id,c.body,c.status,c.created_at,
        i.artisan_id,p.display_name AS artisan_name
      FROM artisan_portfolio_comments c
      JOIN artisan_portfolio_items i ON i.id=c.item_id
      JOIN artisan_profiles p ON p.user_id=i.artisan_id
      WHERE c.status IN ('visible','hidden')
      ORDER BY c.created_at DESC LIMIT 100
    `).all<{ id: string; item_id: string; user_id: string; body: string; status: "visible" | "hidden"; created_at: number; artisan_id: string; artisan_name: string }>();
    const items = await Promise.all(result.results.map(async comment => {
      const account = await getAccountById(c.env.DB, comment.user_id);
      return account ? { ...comment, display_name: account.user.display_name } : { ...comment, display_name: "حساب غير متاح" };
    }));
    return c.json({ items });
  });

  app.patch("/api/v1/admin/artisan-portfolio/comments/:commentId", auth, adminRole, moderate, validateInput(moderationSchema), async c => {
    const admin = await activeAccount(c);
    const commentId = c.req.param("commentId") ?? "";
    const input = c.get("validatedInput") as z.infer<typeof moderationSchema>;
    const status = await ArtisanPortfolioService.moderateComment(c.env.DB, commentId, admin.user.id, input.action, input.reason);
    return c.json({ id: commentId, status });
  });
}
