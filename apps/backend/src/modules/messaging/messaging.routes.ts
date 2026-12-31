import { executeMessagingBatch } from "./services/transaction.service";
import { findIdempotencyReplay, idempotencyInsertIfChanged, readIdempotencyKey } from "../../idempotency";
import { Hono } from "hono";
import { z } from "zod";
import { ulid } from "ulid";
import { publishOutboxIfChanged } from "@amal/events";
import { conversationCreateSchema, emptyInputSchema, messageCreateSchema, type MessageCreate } from "@amal/schemas";
import { requireUlidParam, validateInput } from "../../http";
import { accountsAuth } from "../accounts";
import { getServiceForConversation } from "../services";
import type { AppEnv } from "../../types";

const directConversationCreateSchema = z.object({ artisanId: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/) }).strict();

type ConversationParticipants = { customer_id: string; artisan_id: string };

async function findConversationParticipants(db: D1Database, conversationId: string) {
  return db.prepare(
    "SELECT customer_id,artisan_id FROM conversations WHERE id=? LIMIT 1",
  ).bind(conversationId).first<ConversationParticipants>();
}

function isConversationParticipant(
  conversation: ConversationParticipants | null,
  userId: string,
): conversation is ConversationParticipants {
  return Boolean(conversation && (conversation.customer_id === userId || conversation.artisan_id === userId));
}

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
      ...publishOutboxIfChanged(c.env.DB, { id: ulid(), aggregateId: requestId, aggregateType: "Conversation", eventType: "Messaging.ConversationCreated", schemaVersion: 1, partitionKey: userId, payload: { requestId, customerId: service.customer_id, artisanId: service.artisan_id, createdById: userId }, metadata:{requestId:c.get("requestId")},createdAt: now }),
    ]);
    const conversation = await c.env.DB.prepare("SELECT id FROM conversations WHERE request_id=? AND customer_id=? AND artisan_id=?")
      .bind(requestId, service.customer_id, service.artisan_id).first<{ id: string }>();
    return c.json({ id: conversation?.id ?? id }, 201);
  });

  app.post(base + "/direct", auth, accountsAuth.requireRole(["customer"]), permission, validateInput(directConversationCreateSchema), async c => {
    const customerId = c.get("auth").userId ?? "";
    const { artisanId } = c.get("validatedInput") as z.infer<typeof directConversationCreateSchema>;
    if (!customerId || customerId === artisanId) return c.json({ status: 400, title: "Invalid conversation participants" }, 400);
    const id = ulid(), now = Date.now();
    const results = await executeMessagingBatch(c.env.DB, [
      c.env.DB.prepare("INSERT OR IGNORE INTO conversations(id,request_id,customer_id,artisan_id,created_at) SELECT ?,NULL,?,?,? WHERE EXISTS (SELECT 1 FROM users u JOIN artisan_profiles p ON p.user_id=u.id WHERE u.id=? AND u.status='active' AND p.approval_status='approved' AND (p.is_available=1 OR p.is_showcase=1) AND EXISTS (SELECT 1 FROM artisan_service_offerings o WHERE o.artisan_id=p.user_id AND o.is_active=1)) AND NOT EXISTS (SELECT 1 FROM user_blocks WHERE (blocker_user_id=? AND blocked_user_id=?) OR (blocker_user_id=? AND blocked_user_id=?))")
        .bind(id, customerId, artisanId, now, artisanId, customerId, artisanId, artisanId, customerId),
      ...publishOutboxIfChanged(c.env.DB, { id: ulid(), aggregateId: id, aggregateType: "Conversation", eventType: "Messaging.ConversationCreated", schemaVersion: 1, partitionKey: artisanId, payload: { conversationId: id, customerId, artisanId, createdById: customerId }, metadata:{requestId:c.get("requestId")},createdAt: now }),
      c.env.DB.prepare("DELETE FROM conversation_hidden WHERE conversation_id=(SELECT id FROM conversations WHERE request_id IS NULL AND customer_id=? AND artisan_id=? AND NOT EXISTS (SELECT 1 FROM user_blocks WHERE (blocker_user_id=? AND blocked_user_id=?) OR (blocker_user_id=? AND blocked_user_id=?))) AND user_id=?").bind(customerId, artisanId, customerId, artisanId, artisanId, customerId, customerId),
    ]);
    const conversation = await c.env.DB.prepare("SELECT id FROM conversations WHERE request_id IS NULL AND customer_id=? AND artisan_id=? AND NOT EXISTS (SELECT 1 FROM user_blocks WHERE (blocker_user_id=? AND blocked_user_id=?) OR (blocker_user_id=? AND blocked_user_id=?))")
      .bind(customerId, artisanId, customerId, artisanId, artisanId, customerId).first<{ id: string }>();
    if (!conversation) return c.json({ status: 404, title: "Artisan unavailable for messaging" }, 404);
    return c.json({ id: conversation.id, created: results[0].meta.changes === 1 }, results[0].meta.changes === 1 ? 201 : 200);
  });

  app.get(base, auth, role, permission, validateInput(emptyInputSchema, "none"), async c => {
    const userId = c.get("auth").userId ?? "";
    const rows = await c.env.DB.prepare("SELECT c.*,p.display_name AS artisan_name FROM conversations c JOIN artisan_profiles p ON p.user_id=c.artisan_id WHERE (c.customer_id=? OR c.artisan_id=?) AND NOT EXISTS (SELECT 1 FROM conversation_hidden h WHERE h.conversation_id=c.id AND h.user_id=?) ORDER BY COALESCE(c.last_message_at,0) DESC LIMIT 100").bind(userId, userId, userId).all();
    return c.json({ conversations: rows.results });
  });

  app.get(base + "/hidden", auth, role, permission, validateInput(emptyInputSchema, "none"), async c => {
    const userId = c.get("auth").userId ?? "";
    const rows = await c.env.DB.prepare(
      "SELECT c.*,p.display_name AS artisan_name FROM conversations c JOIN artisan_profiles p ON p.user_id=c.artisan_id JOIN conversation_hidden h ON h.conversation_id=c.id AND h.user_id=? WHERE c.customer_id=? OR c.artisan_id=? ORDER BY h.hidden_at DESC LIMIT 100",
    ).bind(userId, userId, userId).all();
    return c.json({ conversations: rows.results });
  });

  app.post(base + "/:id/hide", auth, role, permission, validateInput(emptyInputSchema, "none"), async c => {
    const userId = c.get("auth").userId ?? "";
    const id = requireUlidParam(c, "id");
    const conversation = await findConversationParticipants(c.env.DB, id);
    if (!isConversationParticipant(conversation, userId)) {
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
    const conversation = await findConversationParticipants(c.env.DB, id);
    if (!isConversationParticipant(conversation, userId)) {
      return c.json({ status: 404, title: "Conversation not found" }, 404);
    }
    const result = await c.env.DB.prepare("DELETE FROM conversation_hidden WHERE conversation_id=? AND user_id=?")
      .bind(id, userId).run();
    return c.json({ hidden: false, changed: result.meta.changes === 1 });
  });

  app.get(base + "/:id/messages", auth, role, permission, validateInput(emptyInputSchema, "none"), async c => {
    const userId = c.get("auth").userId ?? "";
    const id = requireUlidParam(c, "id");
    const conversation = await findConversationParticipants(c.env.DB, id);
    if (!isConversationParticipant(conversation, userId)) return c.json({ status: 404, title: "Conversation not found" }, 404);
    const rows = await c.env.DB.prepare("SELECT * FROM messages WHERE conversation_id=? ORDER BY created_at DESC LIMIT 100").bind(id).all();
    return c.json({ messages: rows.results.reverse() });
  });

  app.post(base + "/:id/messages", auth, role, permission, validateInput(messageCreateSchema), async c => {
    const userId = c.get("auth").userId ?? "";
    const id = requireUlidParam(c, "id");
    const conversation = await c.env.DB.prepare("SELECT customer_id,artisan_id FROM conversations WHERE id=?").bind(id).first<{ customer_id: string;
       artisan_id: string }>();
    if (!conversation || ![conversation.customer_id, conversation.artisan_id].includes(userId)) return c.json({ status: 404, title: "Conversation not found" }, 404);
    const peer = conversation.customer_id === userId ? conversation.artisan_id : conversation.customer_id;
    const body = (c.get("validatedInput") as MessageCreate).body ?? "";
    const key = readIdempotencyKey(c.req.header("Idempotency-Key"));
    const payload = { conversationId: id, body };
    const replay = await findIdempotencyReplay(c.env.DB, { key, userId, module: "messaging.send:" + id, payload });
    if (replay) return c.json(JSON.parse(replay.response), replay.statusCode as 201);
    const messageId = ulid();
    const now = Date.now();
    let results: D1Result[];
    try {
      results = await executeMessagingBatch(c.env.DB,[
        c.env.DB.prepare("INSERT INTO messages(id,conversation_id,sender_id,body,created_at) SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM user_blocks WHERE (blocker_user_id=? AND blocked_user_id=?) OR (blocker_user_id=? AND blocked_user_id=?))").bind(messageId, id, userId, body, now, userId, peer, peer, userId),
        c.env.DB.prepare("UPDATE conversations SET last_message_at=? WHERE id=? AND changes()=1").bind(now, id),
        ...publishOutboxIfChanged(c.env.DB, { id: ulid(), aggregateId: id, aggregateType: "Conversation", eventType: "Messaging.MessageSent", schemaVersion: 1, partitionKey: peer, payload: { messageId, conversationId: id, senderId: userId, recipientId: peer }, metadata:{requestId:c.get("requestId")},createdAt: now }),
        idempotencyInsertIfChanged(c.env.DB, { key, userId, module: "messaging.send:" + id, payload, response: { id: messageId }, statusCode: 201, now }),
      ]);
    } catch (error) {
      const concurrentReplay = await findIdempotencyReplay(c.env.DB, { key, userId, module: "messaging.send:" + id, payload });
      if (concurrentReplay) return c.json(JSON.parse(concurrentReplay.response), concurrentReplay.statusCode as 201);
      throw error;
    }
    if (results[0].meta.changes !== 1) return c.json({ status: 403, title: "Messaging unavailable" }, 403);
    return c.json({ id: messageId }, 201);
  });
}
