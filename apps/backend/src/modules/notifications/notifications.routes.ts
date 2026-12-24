import { executeNotificationBatch } from "./services/transaction.service";
import { Hono } from "hono";
import { ulid } from "ulid";
import { emptyInputSchema } from "@amal/schemas";
import { validateInput } from "../../http";
import { accountsAuth } from "../accounts";
import type { AppEnv } from "../../types";

type OutboxEvent = { id: string; event_type: string; payload: string; created_at: number };

export async function consumeOutboxNotifications(db: D1Database, now = Date.now()) {
  const rows = await db.prepare(
    "SELECT id,event_type,payload,created_at FROM _outbox WHERE status='pending' ORDER BY created_at,id LIMIT 500",
  ).all<OutboxEvent>();

  for (const event of rows.results) {
    try {
      const payload = JSON.parse(event.payload) as Record<string, unknown>;
      const recipient = typeof payload.recipientId === "string"
        ? payload.recipientId
        : event.event_type === "Messaging.ConversationCreated" && typeof payload.createdById === "string"
          ? (payload.createdById === payload.customerId
            ? (typeof payload.artisanId === "string" ? payload.artisanId : null)
            : (typeof payload.customerId === "string" ? payload.customerId : null))
          : typeof payload.customerId === "string"
            ? payload.customerId
            : typeof payload.userId === "string" ? payload.userId : null;

      const title = event.event_type.split(".").pop() ?? "Update";
      const statements: D1PreparedStatement[] = [];
      if (recipient) {
        statements.push(db.prepare(
          "INSERT OR IGNORE INTO notifications(id,user_id,event_id,type,title,body,data_json,created_at) VALUES(?,?,?,?,?,?,?,?)",
        ).bind(ulid(), recipient, event.id, event.event_type, title, "لديك تحديث جديد", JSON.stringify(payload), event.created_at));
      }
      // Unsupported events are intentionally acknowledged without a notification.
      statements.push(db.prepare(
        "UPDATE _outbox SET status='published',published_at=?,last_error=NULL WHERE id=? AND status='pending'",
      ).bind(now, event.id));
      await executeNotificationBatch(db, statements);
    } catch {
      // Keep retries bounded and observable; after six failures maintenance moves
      // the event to the dead-letter queue without exposing payloads in logs.
      await db.prepare(
        "UPDATE _outbox SET attempts=attempts+1,last_error='notification delivery failed',status=CASE WHEN attempts+1>=6 THEN 'failed' ELSE 'pending' END WHERE id=? AND status='pending'",
      ).bind(event.id).run();
    }
  }
}

export function registerNotificationRoutes(app: Hono<AppEnv>) {
  const base = "/api/v1/notifications";
  const auth = accountsAuth.requireAuth();
  const role = accountsAuth.requireRole(["customer", "artisan", "admin", "super_admin"]);
  const permission = accountsAuth.requirePermission("accounts:read:self");

  app.get(base, auth, role, permission, validateInput(emptyInputSchema, "none"), async c => {
    const result = await c.env.DB.prepare(
      "SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 100",
    ).bind(c.get("auth").userId).all();
    return c.json({ notifications: result.results });
  });

  app.patch(base + "/:id/read", auth, role, permission, validateInput(emptyInputSchema, "none"), async c => {
    await c.env.DB.prepare(
      "UPDATE notifications SET read_at=? WHERE id=? AND user_id=?",
    ).bind(Date.now(), c.req.param("id"), c.get("auth").userId).run();
    return c.body(null, 204);
  });
}
