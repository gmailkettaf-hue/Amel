import { Hono } from "hono";
import { z } from "zod";
import { ulid } from "ulid";
import type { CommunityEnv, CommunityPostRow, CommentRow } from "./community.types";
import { notify } from "./community.notifications";

const postSchema = z.object({
  body: z.string().trim().min(1).max(5000),
  kind: z.enum(["post", "question", "service", "advice", "showcase"]).default("post"),
  mediaUrls: z.array(
    z.string().url().max(2048).refine(value => value.startsWith("https://")),
  ).max(4).default([]),
}).strict();

const reportSchema = z.object({
  reason: z.string().trim().min(3).max(300),
}).strict();

const commentSchema = z.object({
  body: z.string().trim().min(1).max(1500),
  replyToId: z.string().max(64).optional(),
}).strict();

const rolesSchema = z.array(z.string().min(1).max(64)).max(16);
const mediaUrlsSchema = z.array(z.string().url().max(2048)).max(4);

function parseStringArray(value: string, schema: z.ZodType<string[]>): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    const result = schema.safeParse(parsed);
    return result.success ? result.data : [];
  } catch {
    return [];
  }
}

export function registerCommunityRoutes(app: Hono<CommunityEnv>): void {
  app.get("/api/v1/community/feed", async c => {
    const requestedLimit = Number(c.req.query("limit") || 15);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(30, Math.max(1, requestedLimit))
      : 15;
    const requestedKind = c.req.query("kind");
    const kind = requestedKind &&
      ["post", "question", "service", "advice", "showcase"].includes(requestedKind)
      ? requestedKind
      : null;
    const cursor = c.req.query("cursor");
    let rows: CommunityPostRow[];

    if (cursor) {
      let decoded = "";
      try {
        decoded = atob(cursor);
      } catch {
        return c.json({ message: "مؤشر التصفح غير صالح." }, 400);
      }

      const [time, id] = decoded.split("|");
      if (!/^\d+$/.test(time || "") || !id) {
        return c.json({ message: "مؤشر التصفح غير صالح." }, 400);
      }

      rows = (await c.env.DB.prepare(
        "SELECT p.*, (SELECT COUNT(*) FROM community_reactions r WHERE r.post_id=p.id) like_count,(SELECT COUNT(*) FROM community_comments cm WHERE cm.post_id=p.id AND cm.status='published') comment_count,EXISTS(SELECT 1 FROM community_reactions r WHERE r.post_id=p.id AND r.user_id=?) liked FROM community_posts p WHERE p.status='published' AND (p.created_at < ? OR (p.created_at=? AND p.id<?)) " +
          (kind ? "AND p.kind=? " : "") +
          "ORDER BY p.created_at DESC,p.id DESC LIMIT ?",
      ).bind(
        c.get("user").id,
        Number(time),
        Number(time),
        id,
        ...(kind ? [kind] : []),
        limit + 1,
      ).all<CommunityPostRow>()).results;
    } else {
      rows = (await c.env.DB.prepare(
        "SELECT p.*, (SELECT COUNT(*) FROM community_reactions r WHERE r.post_id=p.id) like_count,(SELECT COUNT(*) FROM community_comments cm WHERE cm.post_id=p.id AND cm.status='published') comment_count,EXISTS(SELECT 1 FROM community_reactions r WHERE r.post_id=p.id AND r.user_id=?) liked FROM community_posts p WHERE p.status='published' " +
          (kind ? "AND p.kind=? " : "") +
          "ORDER BY p.created_at DESC,p.id DESC LIMIT ?",
      ).bind(
        c.get("user").id,
        ...(kind ? [kind] : []),
        limit + 1,
      ).all<CommunityPostRow>()).results;
    }

    const more = rows.length > limit;
    if (more) rows = rows.slice(0, limit);
    const items = rows.map(post => ({
      ...post,
      author_roles: parseStringArray(post.author_roles, rolesSchema),
      media_urls: parseStringArray(post.media_urls, mediaUrlsSchema),
      liked: Boolean(post.liked),
    }));
    const last = rows.at(-1);
    return c.json({
      items,
      nextCursor: more && last ? btoa(last.created_at + "|" + last.id) : null,
    });
  });

  app.post("/api/v1/community/posts", async c => {
    const input = postSchema.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ message: "بيانات المنشور غير صالحة." }, 400);

    const user = c.get("user");
    const now = Date.now();
    const id = ulid();
    await c.env.DB.prepare(
      "INSERT INTO community_posts(id,author_id,author_name,author_roles,kind,body,media_urls,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
    ).bind(
      id,
      user.id,
      user.displayName,
      JSON.stringify(user.roles),
      input.data.kind,
      input.data.body,
      JSON.stringify(input.data.mediaUrls),
      now,
      now,
    ).run();

    return c.json({ id, createdAt: now }, 201);
  });

  app.post("/api/v1/community/posts/:id/like", async c => {
    const id = c.req.param("id");
    const exists = await c.env.DB.prepare(
      "SELECT id FROM community_posts WHERE id=? AND status='published'",
    ).bind(id).first();
    if (!exists) return c.json({ message: "المنشور غير موجود." }, 404);

    const userId = c.get("user").id;
    const current = await c.env.DB.prepare(
      "SELECT 1 AS yes FROM community_reactions WHERE post_id=? AND user_id=?",
    ).bind(id, userId).first();

    if (current) {
      await c.env.DB.prepare(
        "DELETE FROM community_reactions WHERE post_id=? AND user_id=?",
      ).bind(id, userId).run();
    } else {
      await c.env.DB.prepare(
        "INSERT INTO community_reactions(post_id,user_id,created_at) VALUES(?,?,?)",
      ).bind(id, userId, Date.now()).run();
      const owner = await c.env.DB.prepare(
        "SELECT author_id FROM community_posts WHERE id=?",
      ).bind(id).first<{ author_id: string }>();
      if (owner) {
        await notify(c.env.DB, owner.author_id, userId, "like", id, null, "أعجب بمنشورك.");
      }
    }

    const count = await c.env.DB.prepare(
      "SELECT COUNT(*) AS n FROM community_reactions WHERE post_id=?",
    ).bind(id).first<{ n: number }>();
    return c.json({ liked: !current, likeCount: count?.n ?? 0 });
  });

  app.get("/api/v1/community/posts/:id/comments", async c => {
    const post = await c.env.DB.prepare(
      "SELECT id FROM community_posts WHERE id=? AND status='published'",
    ).bind(c.req.param("id")).first();
    if (!post) return c.json({ message: "المنشور غير موجود." }, 404);

    const result = await c.env.DB.prepare(
      "SELECT id,reply_to_id,author_id,author_name,body,created_at FROM community_comments WHERE post_id=? AND status='published' ORDER BY created_at,id LIMIT 150",
    ).bind(c.req.param("id")).all<CommentRow>();
    return c.json({ items: result.results });
  });

  app.post("/api/v1/community/posts/:id/comments", async c => {
    const post = await c.env.DB.prepare(
      "SELECT id,author_id FROM community_posts WHERE id=? AND status='published'",
    ).bind(c.req.param("id")).first<{ id: string; author_id: string }>();
    if (!post) return c.json({ message: "المنشور غير موجود." }, 404);

    const input = commentSchema.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ message: "التعليق غير صالح." }, 400);

    const user = c.get("user");
    const id = ulid();
    let recipient = post.author_id;
    if (input.data.replyToId) {
      const parent = await c.env.DB.prepare(
        "SELECT id,author_id FROM community_comments WHERE id=? AND post_id=? AND status='published'",
      ).bind(input.data.replyToId, post.id).first<{ id: string; author_id: string }>();
      if (!parent) return c.json({ message: "التعليق الأصلي غير موجود." }, 404);
      recipient = parent.author_id;
    }

    await c.env.DB.prepare(
      "INSERT INTO community_comments(id,post_id,author_id,author_name,body,created_at,reply_to_id) VALUES(?,?,?,?,?,?,?)",
    ).bind(
      id,
      post.id,
      user.id,
      user.displayName,
      input.data.body,
      Date.now(),
      input.data.replyToId || null,
    ).run();

    await notify(
      c.env.DB,
      recipient,
      user.id,
      input.data.replyToId ? "reply" : "comment",
      post.id,
      id,
      input.data.replyToId ? "ردّ على تعليقك." : "علّق على منشورك.",
    );
    return c.json({ id }, 201);
  });

  app.post("/api/v1/community/posts/:id/reports", async c => {
    const post = await c.env.DB.prepare(
      "SELECT id FROM community_posts WHERE id=? AND status='published'",
    ).bind(c.req.param("id")).first();
    if (!post) return c.json({ message: "المنشور غير موجود." }, 404);

    const input = reportSchema.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ message: "سبب البلاغ غير صالح." }, 400);

    try {
      await c.env.DB.prepare(
        "INSERT INTO community_reports(id,post_id,reporter_id,reason,created_at) VALUES(?,?,?,?,?)",
      ).bind(ulid(), c.req.param("id"), c.get("user").id, input.data.reason, Date.now()).run();
    } catch {
      return c.json({ message: "سبق أن أبلغت عن هذا المنشور." }, 409);
    }
    return c.body(null, 204);
  });

  app.delete("/api/v1/community/posts/:id", async c => {
    const user = c.get("user");
    const post = await c.env.DB.prepare(
      "SELECT author_id FROM community_posts WHERE id=?",
    ).bind(c.req.param("id")).first<{ author_id: string }>();
    if (!post) return c.json({ message: "المنشور غير موجود." }, 404);

    if (post.author_id !== user.id && !user.roles.some(role => ["admin", "super_admin"].includes(role))) {
      return c.json({ message: "لا تملك صلاحية حذف هذا المنشور." }, 403);
    }

    await c.env.DB.prepare(
      "UPDATE community_posts SET status='deleted',updated_at=? WHERE id=?",
    ).bind(Date.now(), c.req.param("id")).run();
    return c.body(null, 204);
  });

  app.get("/api/v1/community/notifications", async c => {
    const userId = c.get("user").id;
    const result = await c.env.DB.prepare(
      "SELECT id,type,post_id,comment_id,message,created_at,read_at FROM community_notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 40",
    ).bind(userId).all();
    const unread = await c.env.DB.prepare(
      "SELECT COUNT(*) AS n FROM community_notifications WHERE user_id=? AND read_at IS NULL",
    ).bind(userId).first<{ n: number }>();
    return c.json({ items: result.results, unread: unread?.n ?? 0 });
  });

  app.patch("/api/v1/community/notifications/:id/read", async c => {
    await c.env.DB.prepare(
      "UPDATE community_notifications SET read_at=? WHERE id=? AND user_id=?",
    ).bind(Date.now(), c.req.param("id"), c.get("user").id).run();
    return c.body(null, 204);
  });

  app.post("/api/v1/community/notifications/read-all", async c => {
    await c.env.DB.prepare(
      "UPDATE community_notifications SET read_at=? WHERE user_id=? AND read_at IS NULL",
    ).bind(Date.now(), c.get("user").id).run();
    return c.body(null, 204);
  });
}
