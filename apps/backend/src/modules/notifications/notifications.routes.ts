import { executeNotificationBatch } from "./services/transaction.service";
import { logger } from "@amal/logging";
import { Hono } from "hono";
import { ulid } from "ulid";
import { emptyInputSchema } from "@amal/schemas";
import { requireUlidParam, validateInput } from "../../http";
import { accountsAuth } from "../accounts";
import type { AppEnv } from "../../types";

type OutboxEvent = { id: string; event_type: string; payload: string; metadata: string | null; created_at: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function outboxRequestId(metadata: string | null): string | null {
  if (!metadata) return null;
  try {
    const value: unknown = JSON.parse(metadata);
    return isRecord(value) && typeof value.requestId === "string" ? value.requestId : null;
  } catch {
    return null;
  }
}

export async function consumeOutboxNotifications(db: D1Database, now = Date.now()) {
  const rows = await db.prepare(
    "SELECT id,event_type,payload,metadata,created_at FROM _outbox WHERE status='pending' ORDER BY created_at,id LIMIT 500",
  ).all<OutboxEvent>();

  for (const event of rows.results) {
    try {
      const parsedPayload: unknown = JSON.parse(event.payload);
      if (!isRecord(parsedPayload)) throw new Error("Invalid outbox payload shape");
      const payload = parsedPayload;
      // Only events with an explicit recipient are user-facing. Conversation creation
      // is the sole derived-recipient case: notify the participant who did not create it.
      const recipient = typeof payload.recipientId === "string" && payload.recipientId.length > 0
        ? payload.recipientId
        : event.event_type === "Messaging.ConversationCreated" &&
            typeof payload.createdById === "string" &&
            typeof payload.customerId === "string" &&
            typeof payload.artisanId === "string"
          ? payload.createdById === payload.customerId
            ? payload.artisanId
            : payload.createdById === payload.artisanId
              ? payload.customerId
              : null
          : null;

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
      logger.error("outbox.notification.failed", { eventId:event.id, eventType:event.event_type, requestId:outboxRequestId(event.metadata) });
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

  app.get(base + "/unread-count", auth, role, permission, validateInput(emptyInputSchema, "none"), async c => {
    const result = await c.env.DB.prepare(
      "SELECT COUNT(*) AS count FROM notifications WHERE user_id=? AND read_at IS NULL",
    ).bind(c.get("auth").userId).first<{ count: number }>();
    return c.json({ count: Number(result?.count ?? 0) });
  });

  app.patch(base + "/:id/read", auth, role, permission, validateInput(emptyInputSchema, "none"), async c => {
    await c.env.DB.prepare(
      "UPDATE notifications SET read_at=? WHERE id=? AND user_id=? AND read_at IS NULL",
    ).bind(Date.now(), requireUlidParam(c, "id"), c.get("auth").userId).run();
    return c.body(null, 204);
  });
}
