import { Hono, type Context } from "hono";
import { z } from "zod";
import { ConflictError, ForbiddenError, NotFoundError } from "@amal/errors";
import { emptyInputSchema } from "@amal/schemas";
import { ulid } from "ulid";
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
    JOIN users u ON u.id=p.user_id
    WHERE i.id=? AND i.status='active' AND u.status='active'
      AND p.approval_status='approved' AND (p.is_available=1 OR p.is_showcase=1)
    LIMIT 1
  `).bind(id).first<{ id: string; artisan_id: string; like_count: number; comment_count: number }>();
  if (!item) throw new NotFoundError("Portfolio item not found");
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
      SELECT p.user_id FROM artisan_profiles p JOIN users u ON u.id=p.user_id
      WHERE p.user_id=? AND u.status='active' AND p.approval_status='approved'
        AND (p.is_available=1 OR p.is_showcase=1) LIMIT 1
    `).bind(artisanId).first<{ user_id: string }>();
    if (!profile) throw new NotFoundError("Artisan not found");
    const result = await c.env.DB.prepare(`
      SELECT id,artisan_id,media_type,media_url,position,like_count,comment_count,created_at
      FROM artisan_portfolio_items WHERE artisan_id=? AND status='active'
      ORDER BY position ASC,created_at ASC LIMIT 50
    `).bind(artisanId).all();
    return c.json({ items: result.results });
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
    const now = Date.now();
    const result = await c.env.DB.batch([
      c.env.DB.prepare(`INSERT OR IGNORE INTO artisan_portfolio_likes(item_id,user_id,created_at)
        SELECT ?,?,? WHERE EXISTS(
          SELECT 1 FROM artisan_portfolio_items i JOIN artisan_profiles p ON p.user_id=i.artisan_id
          JOIN users u ON u.id=p.user_id
          WHERE i.id=? AND i.status='active' AND u.status='active' AND p.approval_status='approved'
            AND (p.is_available=1 OR p.is_showcase=1)
        )`).bind(id, user.user.id, now, id),
      c.env.DB.prepare("UPDATE artisan_portfolio_items SET like_count=like_count+1,updated_at=? WHERE id=? AND changes()=1").bind(now, id),
    ]);
    return c.json({ liked: true, changed: result[0].meta.changes === 1 });
  });

  app.delete("/api/v1/artisans/portfolio/:itemId/like", auth, roles, interact, validateInput(emptyInputSchema, "none"), async c => {
    const user = await activeAccount(c);
    const id = itemId(c);
    const result = await c.env.DB.batch([
      c.env.DB.prepare("DELETE FROM artisan_portfolio_likes WHERE item_id=? AND user_id=?").bind(id, user.user.id),
      c.env.DB.prepare("UPDATE artisan_portfolio_items SET like_count=MAX(0,like_count-1),updated_at=? WHERE id=? AND changes()=1").bind(Date.now(), id),
    ]);
    return c.json({ liked: false, changed: result[0].meta.changes === 1 });
  });

  app.get("/api/v1/artisans/portfolio/:itemId/comments", validateInput(emptyInputSchema, "none"), async c => {
    const item = await assertPublicItem(c, itemId(c));
    const result = await c.env.DB.prepare(`
      SELECT c.id,c.user_id,u.display_name,c.body,c.created_at
      FROM artisan_portfolio_comments c JOIN users u ON u.id=c.user_id
      WHERE c.item_id=? AND c.status='visible' AND u.status='active'
      ORDER BY c.created_at DESC LIMIT 50
    `).bind(item.id).all();
    return c.json({ comments: result.results });
  });

  app.post("/api/v1/artisans/portfolio/:itemId/comments", auth, roles, interact, validateInput(commentSchema), async c => {
    const user = await activeAccount(c);
    const item = await assertPublicItem(c, itemId(c));
    const { body } = c.get("validatedInput") as z.infer<typeof commentSchema>;
    const previous = await c.env.DB.prepare(`
      SELECT body FROM artisan_portfolio_comments
      WHERE item_id=? AND user_id=? AND status='visible'
      ORDER BY created_at DESC LIMIT 1
    `).bind(item.id, user.user.id).first<{ body: string }>();
    if (previous?.body === body) throw new ConflictError("Repeated consecutive comments are not allowed");
    const id = ulid(), now = Date.now();
    const result = await c.env.DB.batch([
      c.env.DB.prepare(`INSERT INTO artisan_portfolio_comments(id,item_id,user_id,body,created_at,updated_at)
        SELECT ?,?,?,?, ?,? WHERE EXISTS(
          SELECT 1 FROM artisan_portfolio_items i JOIN artisan_profiles p ON p.user_id=i.artisan_id
          JOIN users u ON u.id=p.user_id WHERE i.id=? AND i.status='active'
          AND u.status='active' AND p.approval_status='approved' AND (p.is_available=1 OR p.is_showcase=1)
        )
        AND NOT EXISTS(
          SELECT 1 FROM (SELECT body FROM artisan_portfolio_comments
            WHERE item_id=? AND user_id=? AND status='visible'
            ORDER BY created_at DESC LIMIT 1) previous WHERE previous.body=?
        )`).bind(id, item.id, user.user.id, body, now, now, item.id, item.id, user.user.id, body),
      c.env.DB.prepare("UPDATE artisan_portfolio_items SET comment_count=comment_count+1,updated_at=? WHERE id=? AND changes()=1").bind(now, item.id),
    ]);
    if (result[0].meta.changes !== 1) {
      const latest = await c.env.DB.prepare("SELECT body FROM artisan_portfolio_comments WHERE item_id=? AND user_id=? AND status='visible' ORDER BY created_at DESC LIMIT 1")
        .bind(item.id, user.user.id).first<{ body: string }>();
      if (latest?.body === body) throw new ConflictError("Repeated consecutive comments are not allowed");
      throw new NotFoundError("Portfolio item not found");
    }
    return c.json({ id }, 201);
  });

  app.delete("/api/v1/artisans/portfolio/comments/:commentId", auth, roles, interact, validateInput(emptyInputSchema, "none"), async c => {
    const user = await activeAccount(c);
    const commentId = c.req.param("commentId") ?? "";
    const comment = await c.env.DB.prepare("SELECT id,item_id,user_id FROM artisan_portfolio_comments WHERE id=? AND status='visible' LIMIT 1")
      .bind(commentId).first<{ id: string; item_id: string; user_id: string }>();
    if (!comment || comment.user_id !== user.user.id) throw new NotFoundError("Your visible comment was not found");
    const result = await c.env.DB.batch([
      c.env.DB.prepare("UPDATE artisan_portfolio_comments SET status='deleted',updated_at=? WHERE id=? AND user_id=? AND status='visible'")
        .bind(Date.now(), commentId, user.user.id),
      c.env.DB.prepare("UPDATE artisan_portfolio_items SET comment_count=MAX(0,comment_count-1),updated_at=? WHERE id=? AND changes()=1")
        .bind(Date.now(), comment.item_id),
    ]);
    return c.json({ deleted: result[0].meta.changes === 1 });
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
      SELECT c.id,c.item_id,c.user_id,u.display_name,c.body,c.status,c.created_at,
        i.artisan_id,p.display_name AS artisan_name
      FROM artisan_portfolio_comments c
      JOIN users u ON u.id=c.user_id
      JOIN artisan_portfolio_items i ON i.id=c.item_id
      JOIN artisan_profiles p ON p.user_id=i.artisan_id
      WHERE c.status IN ('visible','hidden')
      ORDER BY c.created_at DESC LIMIT 100
    `).all();
    return c.json({ items: result.results });
  });

  app.patch("/api/v1/admin/artisan-portfolio/comments/:commentId", auth, adminRole, moderate, validateInput(moderationSchema), async c => {
    const admin = await activeAccount(c);
    const commentId = c.req.param("commentId") ?? "";
    const input = c.get("validatedInput") as z.infer<typeof moderationSchema>;
    const current = await c.env.DB.prepare("SELECT id,item_id,status FROM artisan_portfolio_comments WHERE id=? LIMIT 1")
      .bind(commentId).first<{ id: string; item_id: string; status: "visible" | "hidden" | "deleted" }>();
    if (!current || current.status === "deleted") throw new NotFoundError("Comment not found");
    const next = input.action === "hide" ? "hidden" : input.action === "restore" ? "visible" : "deleted";
    if ((input.action === "hide" && current.status !== "visible") || (input.action === "restore" && current.status !== "hidden")) {
      throw new ConflictError("Comment status changed or action is not allowed");
    }
    const delta = current.status === "visible" && next !== "visible" ? -1 : current.status !== "visible" && next === "visible" ? 1 : 0;
    const now = Date.now();
    const result = await c.env.DB.batch([
      c.env.DB.prepare("UPDATE artisan_portfolio_comments SET status=?,updated_at=? WHERE id=? AND status=?")
        .bind(next, now, commentId, current.status),
      c.env.DB.prepare("UPDATE artisan_portfolio_items SET comment_count=MAX(0,comment_count+?),updated_at=? WHERE id=? AND changes()=1")
        .bind(delta, now, current.item_id),
      c.env.DB.prepare(`INSERT INTO artisan_portfolio_moderation_audit(id,comment_id,actor_id,action,reason,created_at)
        SELECT ?,?,?,?,?,? WHERE changes()=1`)
        .bind(ulid(), commentId, admin.user.id, input.action, input.reason ?? null, now),
    ]);
    if (result[0].meta.changes !== 1) throw new ConflictError("Comment status changed concurrently");
    return c.json({ id: commentId, status: next });
  });
}
