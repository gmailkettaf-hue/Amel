import { ConflictError, NotFoundError } from "@amal/errors";
import { ulid } from "ulid";

export type PortfolioModerationAction = "hide" | "restore" | "delete";
type PortfolioCommentStatus = "visible" | "hidden" | "deleted";

export class ArtisanPortfolioService {
  static async like(db: D1Database, itemId: string, userId: string, now = Date.now()) {
    const result = await db.batch([
      db.prepare(`INSERT OR IGNORE INTO artisan_portfolio_likes(item_id,user_id,created_at)
        SELECT ?,?,? WHERE EXISTS(
          SELECT 1 FROM artisan_portfolio_items i JOIN artisan_profiles p ON p.user_id=i.artisan_id
          JOIN users u ON u.id=p.user_id
          WHERE i.id=? AND i.status='active' AND u.status='active' AND p.approval_status='approved'
            AND (p.is_available=1 OR p.is_showcase=1)
        )`).bind(itemId, userId, now, itemId),
      db.prepare("UPDATE artisan_portfolio_items SET like_count=like_count+1,updated_at=? WHERE id=? AND changes()=1").bind(now, itemId),
    ]);
    return result[0].meta.changes === 1;
  }

  static async unlike(db: D1Database, itemId: string, userId: string, now = Date.now()) {
    const result = await db.batch([
      db.prepare("DELETE FROM artisan_portfolio_likes WHERE item_id=? AND user_id=?").bind(itemId, userId),
      db.prepare("UPDATE artisan_portfolio_items SET like_count=MAX(0,like_count-1),updated_at=? WHERE id=? AND changes()=1").bind(now, itemId),
    ]);
    return result[0].meta.changes === 1;
  }

  static async addComment(db: D1Database, itemId: string, userId: string, body: string, now = Date.now()) {
    const previous = await db.prepare(`
      SELECT body FROM artisan_portfolio_comments
      WHERE item_id=? AND user_id=? AND status='visible'
      ORDER BY created_at DESC LIMIT 1
    `).bind(itemId, userId).first<{ body: string }>();
    if (previous?.body === body) throw new ConflictError("Repeated consecutive comments are not allowed");
    const id = ulid();
    const result = await db.batch([
      db.prepare(`INSERT INTO artisan_portfolio_comments(id,item_id,user_id,body,created_at,updated_at)
        SELECT ?,?,?,?, ?,? WHERE EXISTS(
          SELECT 1 FROM artisan_portfolio_items i JOIN artisan_profiles p ON p.user_id=i.artisan_id
          JOIN users u ON u.id=p.user_id WHERE i.id=? AND i.status='active'
          AND u.status='active' AND p.approval_status='approved' AND (p.is_available=1 OR p.is_showcase=1)
        )
        AND NOT EXISTS(
          SELECT 1 FROM (SELECT body FROM artisan_portfolio_comments
            WHERE item_id=? AND user_id=? AND status='visible'
            ORDER BY created_at DESC LIMIT 1) previous WHERE previous.body=?
        )`).bind(id, itemId, userId, body, now, now, itemId, itemId, userId, body),
      db.prepare("UPDATE artisan_portfolio_items SET comment_count=comment_count+1,updated_at=? WHERE id=? AND changes()=1").bind(now, itemId),
    ]);
    if (result[0].meta.changes !== 1) {
      const latest = await db.prepare("SELECT body FROM artisan_portfolio_comments WHERE item_id=? AND user_id=? AND status='visible' ORDER BY created_at DESC LIMIT 1")
        .bind(itemId, userId).first<{ body: string }>();
      if (latest?.body === body) throw new ConflictError("Repeated consecutive comments are not allowed");
      throw new NotFoundError("Portfolio item not found");
    }
    return id;
  }

  static async deleteOwnComment(db: D1Database, commentId: string, userId: string, now = Date.now()) {
    const comment = await db.prepare("SELECT id,item_id,user_id FROM artisan_portfolio_comments WHERE id=? AND status='visible' LIMIT 1")
      .bind(commentId).first<{ id: string; item_id: string; user_id: string }>();
    if (!comment || comment.user_id !== userId) throw new NotFoundError("Your visible comment was not found");
    const result = await db.batch([
      db.prepare("UPDATE artisan_portfolio_comments SET status='deleted',updated_at=? WHERE id=? AND user_id=? AND status='visible'")
        .bind(now, commentId, userId),
      db.prepare("UPDATE artisan_portfolio_items SET comment_count=MAX(0,comment_count-1),updated_at=? WHERE id=? AND changes()=1")
        .bind(now, comment.item_id),
    ]);
    return result[0].meta.changes === 1;
  }

  static async moderateComment(db: D1Database, commentId: string, actorId: string, action: PortfolioModerationAction, reason?: string, now = Date.now()) {
    const current = await db.prepare("SELECT id,item_id,status FROM artisan_portfolio_comments WHERE id=? LIMIT 1")
      .bind(commentId).first<{ id: string; item_id: string; status: PortfolioCommentStatus }>();
    if (!current || current.status === "deleted") throw new NotFoundError("Comment not found");
    if ((action === "hide" && current.status !== "visible") || (action === "restore" && current.status !== "hidden")) {
      throw new ConflictError("Comment status changed or action is not allowed");
    }
    const next: PortfolioCommentStatus = action === "hide" ? "hidden" : action === "restore" ? "visible" : "deleted";
    const delta = current.status === "visible" && next !== "visible" ? -1 : current.status !== "visible" && next === "visible" ? 1 : 0;
    const result = await db.batch([
      db.prepare("UPDATE artisan_portfolio_comments SET status=?,updated_at=? WHERE id=? AND status=?")
        .bind(next, now, commentId, current.status),
      db.prepare("UPDATE artisan_portfolio_items SET comment_count=MAX(0,comment_count+?),updated_at=? WHERE id=? AND changes()=1")
        .bind(delta, now, current.item_id),
      db.prepare(`INSERT INTO artisan_portfolio_moderation_audit(id,comment_id,actor_id,action,reason,created_at)
        SELECT ?,?,?,?,?,? WHERE changes()=1`)
        .bind(ulid(), commentId, actorId, action, reason ?? null, now),
    ]);
    if (result[0].meta.changes !== 1) throw new ConflictError("Comment status changed concurrently");
    return next;
  }
}
