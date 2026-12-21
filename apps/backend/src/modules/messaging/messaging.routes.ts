import { executeMessagingBatch } from "./services/transaction.service";
import { Hono } from "hono";
import { ulid } from "ulid";
import { publishOutbox } from "@amal/events";
import { emptyInputSchema, messageCreateSchema, type MessageCreate } from "@amal/schemas";
import { validateInput } from "../../http";
import { accountsAuth, hasUserBlock } from "../accounts";
import type { AppEnv } from "../../types";

export function registerMessagingRoutes(app: Hono<AppEnv>) {
  const base = "/api/v1/conversations";
  const auth = accountsAuth.requireAuth();
  const role = accountsAuth.requireRole(["customer", "artisan"]);
  const permission = accountsAuth.requirePermission("accounts:read:self");

  app.get(base, auth, role, permission, validateInput(emptyInputSchema, "none"), async c => {
    const userId = c.get("auth").userId ?? "";
    const rows = await c.env.DB.prepare("SELECT * FROM conversations WHERE customer_id=? OR artisan_id=? ORDER BY COALESCE(last_message_at,0) DESC LIMIT 100").bind(userId, userId).all();
    return c.json({ conversations: rows.results });
  });

  app.get(base + "/:id/messages", auth, role, permission, validateInput(emptyInputSchema, "none"), async c => {
    const userId = c.get("auth").userId ?? "";
    const id = c.req.param("id") ?? "";
    const conversation = await c.env.DB.prepare("SELECT customer_id,artisan_id FROM conversations WHERE id=?").bind(id).first<{ customer_id: string; artisan_id: string }>();
    if (!conversation || ![conversation.customer_id, conversation.artisan_id].includes(userId)) return c.json({ status: 404, title: "Conversation not found" }, 404);
    const rows = await c.env.DB.prepare("SELECT * FROM messages WHERE conversation_id=? ORDER BY created_at DESC LIMIT 100").bind(id).all();
    return c.json({ messages: rows.results.reverse() });
  });

  app.post(base + "/:id/messages", auth, role, permission, validateInput(messageCreateSchema), async c => {
    const userId = c.get("auth").userId ?? "";
    const id = c.req.param("id") ?? "";
    const conversation = await c.env.DB.prepare("SELECT customer_id,artisan_id FROM conversations WHERE id=?").bind(id).first<{ customer_id: string; artisan_id: string }>();
    if (!conversation || ![conversation.customer_id, conversation.artisan_id].includes(userId)) return c.json({ status: 404, title: "Conversation not found" }, 404);
    const peer = conversation.customer_id === userId ? conversation.artisan_id : conversation.customer_id;
    if (await hasUserBlock(c.env.DB, userId, peer) || await hasUserBlock(c.env.DB, peer, userId)) return c.json({ status: 403, title: "Messaging unavailable" }, 403);
    const body = (c.get("validatedInput") as MessageCreate).body ?? "";
    const messageId = ulid();
    const now = Date.now();
    await executeMessagingBatch(c.env.DB,[
      c.env.DB.prepare("INSERT INTO messages(id,conversation_id,sender_id,body,created_at) VALUES(?,?,?,?,?)").bind(messageId, id, userId, body, now),
      c.env.DB.prepare("UPDATE conversations SET last_message_at=? WHERE id=?").bind(now, id),
      ...publishOutbox(c.env.DB, { id: ulid(), aggregateId: id, aggregateType: "Conversation", eventType: "Messaging.MessageSent", schemaVersion: 1, partitionKey: peer, payload: { messageId, conversationId: id, senderId: userId, recipientId: peer }, createdAt: now }),
    ]);
    return c.json({ id: messageId }, 201);
  });
}
