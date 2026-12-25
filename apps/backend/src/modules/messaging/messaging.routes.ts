import { executeMessagingBatch } from "./services/transaction.service";
import { Hono } from "hono";
import { ulid } from "ulid";
import { publishOutboxIfChanged } from "@amal/events";
import { conversationCreateSchema, emptyInputSchema, messageCreateSchema, type MessageCreate } from "@amal/schemas";
import { requireUlidParam, validateInput } from "../../http";
import { accountsAuth } from "../accounts";
import { getServiceForConversation } from "../services";
import type { AppEnv } from "../../types";

export function registerMessagingRoutes(app: Hono<AppEnv>) {
  const base = "/api/v1/conversations";
  const auth = accountsAuth.requireAuth();
  const role = accountsAuth.requireRole(["customer", "artisan"]);
  const permission = accountsAuth.requirePermission("accounts:read:self");


  app.post(base, auth, role, permission, validateInput(conversationCreateSchema), async c => {
    const userId = c.get("auth").userId ?? "";
    const requestId = (c.get("validatedInput") as { requestId: string }).requestId;
    const service = await getServiceForConversation(c.env.DB, requestId, userId);
    if (!service) return c.json({ status: 404, title: "Service not found" }, 404);
    const id = ulid(), now = Date.now();
    await executeMessagingBatch(c.env.DB, [
      c.env.DB.prepare("INSERT OR IGNORE INTO conversations(id,request_id,customer_id,artisan_id,created_at) VALUES(?,?,?,?,?)").bind(id, requestId, service.customer_id, service.artisan_id, now),
      ...publishOutboxIfChanged(c.env.DB, { id: ulid(), aggregateId: requestId, aggregateType: "Conversation", eventType: "Messaging.ConversationCreated", schemaVersion: 1, partitionKey: userId, payload: { requestId, customerId: service.customer_id, artisanId: service.artisan_id, createdById: userId }, createdAt: now }),
    ]);
    const conversation = await c.env.DB.prepare("SELECT id FROM conversations WHERE request_id=? AND customer_id=? AND artisan_id=?")
      .bind(requestId, service.customer_id, service.artisan_id).first<{ id: string }>();
    return c.json({ id: conversation?.id ?? id }, 201);
  });

  app.get(base, auth, role, permission, validateInput(emptyInputSchema, "none"), async c => {
    const userId = c.get("auth").userId ?? "";
    const rows = await c.env.DB.prepare("SELECT c.* FROM conversations c WHERE (c.customer_id=? OR c.artisan_id=?) AND NOT EXISTS (SELECT 1 FROM conversation_hidden h WHERE h.conversation_id=c.id AND h.user_id=?) ORDER BY COALESCE(c.last_message_at,0) DESC LIMIT 100").bind(userId, userId, userId).all();
    return c.json({ conversations: rows.results });
  });



  app.get(base + "/hidden", auth, role, permission, validateInput(emptyInputSchema, "none"), async c => {
    const userId = c.get("auth").userId ?? "";
    const rows = await c.env.DB.prepare(
      "SELECT c.* FROM conversations c JOIN conversation_hidden h ON h.conversation_id=c.id AND h.user_id=? WHERE c.customer_id=? OR c.artisan_id=? ORDER BY h.hidden_at DESC LIMIT 100",
    ).bind(userId, userId, userId).all();
    return c.json({ conversations: rows.results });
  });

  app.post(base + "/:id/hide", auth, role, permission, validateInput(emptyInputSchema, "none"), async c => {
    const userId = c.get("auth").userId ?? "";
    const id = requireUlidParam(c, "id");
    const conversation = await c.env.DB.prepare("SELECT customer_id,artisan_id FROM conversations WHERE id=?")
      .bind(id).first<{ customer_id: string; artisan_id: string }>();
    if (!conversation || ![conversation.customer_id, conversation.artisan_id].includes(userId)) {
      return c.json({ status: 404, title: "Conversation not found" }, 404);
    }
    const result = await c.env.DB.prepare(
      "INSERT OR IGNORE INTO conversation_hidden(conversation_id,user_id,hidden_at) VALUES(?,?,?)",
    ).bind(id, userId, Date.now()).run();
    return c.json({ hidden: true, changed: result.meta.changes === 1 });
  });

  app.delete(base + "/:id/hide", auth, role, permission, validateInput(emptyInputSchema, "none"), async c => {
    const userId = c.get("auth").userId ?? "";
    const id = requireUlidParam(c, "id");
    const conversation = await c.env.DB.prepare("SELECT customer_id,artisan_id FROM conversations WHERE id=?")
      .bind(id).first<{ customer_id: string; artisan_id: string }>();
    if (!conversation || ![conversation.customer_id, conversation.artisan_id].includes(userId)) {
      return c.json({ status: 404, title: "Conversation not found" }, 404);
    }
    const result = await c.env.DB.prepare("DELETE FROM conversation_hidden WHERE conversation_id=? AND user_id=?")
      .bind(id, userId).run();
    return c.json({ hidden: false, changed: result.meta.changes === 1 });
  });

  app.get(base + "/:id/messages", auth, role, permission, validateInput(emptyInputSchema, "none"), async c => {
    const userId = c.get("auth").userId ?? "";
    const id = requireUlidParam(c, "id");
    const conversation = await c.env.DB.prepare("SELECT customer_id,artisan_id FROM conversations WHERE id=?").bind(id).first<{ customer_id: string; artisan_id: string }>();
    if (!conversation || ![conversation.customer_id, conversation.artisan_id].includes(userId)) return c.json({ status: 404, title: "Conversation not found" }, 404);
    const rows = await c.env.DB.prepare("SELECT * FROM messages WHERE conversation_id=? ORDER BY created_at DESC LIMIT 100").bind(id).all();
    return c.json({ messages: rows.results.reverse() });
  });

  app.post(base + "/:id/messages", auth, role, permission, validateInput(messageCreateSchema), async c => {
    const userId = c.get("auth").userId ?? "";
    const id = requireUlidParam(c, "id");
    const conversation = await c.env.DB.prepare("SELECT customer_id,artisan_id FROM conversations WHERE id=?").bind(id).first<{ customer_id: string; artisan_id: string }>();
    if (!conversation || ![conversation.customer_id, conversation.artisan_id].includes(userId)) return c.json({ status: 404, title: "Conversation not found" }, 404);
    const peer = conversation.customer_id === userId ? conversation.artisan_id : conversation.customer_id;
    const body = (c.get("validatedInput") as MessageCreate).body ?? "";
    const messageId = ulid();
    const now = Date.now();
    const results = await executeMessagingBatch(c.env.DB,[
      c.env.DB.prepare("INSERT INTO messages(id,conversation_id,sender_id,body,created_at) SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM user_blocks WHERE (blocker_user_id=? AND blocked_user_id=?) OR (blocker_user_id=? AND blocked_user_id=?))").bind(messageId, id, userId, body, now, userId, peer, peer, userId),
      c.env.DB.prepare("UPDATE conversations SET last_message_at=? WHERE id=? AND changes()=1").bind(now, id),
      ...publishOutboxIfChanged(c.env.DB, { id: ulid(), aggregateId: id, aggregateType: "Conversation", eventType: "Messaging.MessageSent", schemaVersion: 1, partitionKey: peer, payload: { messageId, conversationId: id, senderId: userId, recipientId: peer }, createdAt: now }),
    ]);
    if (results[0].meta.changes !== 1) return c.json({ status: 403, title: "Messaging unavailable" }, 403);
    return c.json({ id: messageId }, 201);
  });
}
