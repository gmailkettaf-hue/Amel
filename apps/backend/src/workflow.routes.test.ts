import { beforeEach, describe, expect, it } from "vitest";
import { ulid } from "ulid";
import { env } from "cloudflare:workers";
import { app } from "./index";
import type { Env } from "./types";
import { signAccessToken } from "./modules/accounts";
import { consumeOutboxNotifications } from "./modules/notifications";

const workerEnv: Env = { DB: env.DB, APP_ENV: "test", JWT_SECRET: "workers-vitest-test-secret-32-characters-minimum", AUTH_PEPPER: "workers-vitest-test-pepper-32-characters-minimum" };
const customerId = "01ARZ3NDEKTSV4RRFFQ69G5FC1";
const artisanId = "01ARZ3NDEKTSV4RRFFQ69G5FC2";
const adminId = "01ARZ3NDEKTSV4RRFFQ69G5FC3";
const outsiderId = "01ARZ3NDEKTSV4RRFFQ69G5FC7";
const categoryId = "01ARZ3NDEKTSV4RRFFQ69G5F01";

async function token(userId: string, roles: string[]) {
  return (await signAccessToken(userId, roles, workerEnv.JWT_SECRET)).token;
}
function send(path: string, method: string, body: unknown, bearer: string, idempotencyKey?: string) {
  return app.request(path, { method, headers: { Authorization: "Bearer " + bearer, "Content-Type": "application/json", ...(idempotencyKey || (method.toUpperCase() === "POST" && path === "/api/v1/requests") ? { "Idempotency-Key": idempotencyKey ?? ulid() } : {}) }, body: JSON.stringify(body) }, workerEnv);
}
function get(path: string, bearer: string) {
  return app.request(path, { headers: { Authorization: "Bearer " + bearer } }, workerEnv);
}

describe("MVP workflow routes", () => {
  let customerToken = "", artisanToken = "", adminToken = "";
  beforeEach(async () => {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM notifications"),
      env.DB.prepare("DELETE FROM user_blocks"),
      env.DB.prepare("DELETE FROM moderation_queue"),
      env.DB.prepare("DELETE FROM admin_actions_log"),
      env.DB.prepare("DELETE FROM _idempotency"),
      env.DB.prepare("DELETE FROM messages"),
      env.DB.prepare("DELETE FROM conversation_mutes"),
      env.DB.prepare("DELETE FROM conversations"),
      env.DB.prepare("DELETE FROM reviews"),
      env.DB.prepare("DELETE FROM service_orders"),
      env.DB.prepare("DELETE FROM quotes"),
      env.DB.prepare("DELETE FROM request_artisans"),
      env.DB.prepare("DELETE FROM service_requests"),
      env.DB.prepare("DELETE FROM artisan_service_offerings WHERE artisan_id=?").bind(artisanId),
      env.DB.prepare("DELETE FROM artisan_profiles WHERE user_id=?").bind(artisanId),
      env.DB.prepare("DELETE FROM _outbox"),
      env.DB.prepare("DELETE FROM _idempotency WHERE key LIKE ? OR key LIKE ?").bind(customerId + ":%", artisanId + ":%"),
      env.DB.prepare("DELETE FROM user_roles WHERE user_id IN (?,?,?,?)").bind(customerId, artisanId, adminId, outsiderId),
      env.DB.prepare("DELETE FROM users WHERE id IN (?,?,?,?)").bind(customerId, artisanId, adminId, outsiderId),
      env.DB.prepare("INSERT INTO users(id,phone,display_name,status,created_at,updated_at) VALUES(?,?,'Customer','active',1,1)").bind(customerId, "+213550000001"),
      env.DB.prepare("INSERT INTO users(id,phone,display_name,status,created_at,updated_at) VALUES(?,?,'Artisan','active',1,1)").bind(artisanId, "+213550000002"),
      env.DB.prepare("INSERT INTO users(id,phone,display_name,status,created_at,updated_at) VALUES(?,?,'Admin','active',1,1)").bind(adminId, "+213550000003"),
      env.DB.prepare("INSERT INTO users(id,phone,display_name,status,created_at,updated_at) VALUES(?,?,'Outsider','active',1,1)").bind(outsiderId, "+213550000007"),
      env.DB.prepare("INSERT INTO artisan_profiles(user_id,display_name,commune,created_at,updated_at) VALUES(?,'Artisan','El Eulma',1,1)").bind(artisanId),
      env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'customer',1)").bind(customerId),
      env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'artisan',1)").bind(artisanId),
      env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'admin',1)").bind(adminId),
      env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'customer',1)").bind(outsiderId),
    ]);
    customerToken = await token(customerId, ["customer"]);
    artisanToken = await token(artisanId, ["artisan"]);
    adminToken = await token(adminId, ["admin"]);
  });

  it("runs request, quote, service and review lifecycle", async () => {
    const invalid = await send("/api/v1/requests", "POST", { title: "x" }, customerToken);
    expect(invalid.status).toBe(422);
    const created = await send("/api/v1/requests", "POST", { categoryId, title: "Repair plumbing", description: "Water leak in the kitchen", commune: "El Eulma" }, customerToken);
    expect(created.status).toBe(201);
    const requestId = (await created.json() as { id: string }).id;
    const requestEvent = await env.DB.prepare("SELECT metadata FROM _outbox WHERE event_type='Requests.Created' AND aggregate_id=?")
      .bind(requestId).first<{ metadata:string|null }>();
    expect(JSON.parse(requestEvent?.metadata ?? "{}")).toMatchObject({ requestId:created.headers.get("X-Request-Id") });
    expect((await get("/api/v1/requests/me", customerToken)).status).toBe(200);

    const missingRequest = await get("/api/v1/requests/" + ulid(), customerToken);
    expect(missingRequest.status).toBe(404);
    expect(missingRequest.headers.get("Content-Type")).toContain("application/problem+json");
    const missingRequestBody = await missingRequest.json() as Record<string, unknown>;
    expect(missingRequestBody).toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(missingRequestBody.requestId).toBe(missingRequest.headers.get("X-Request-Id"));

    // Requests.Created carries customerId for domain context, not as an instruction
    // to create a self-notification for the event producer.
    await consumeOutboxNotifications(env.DB, 50);
    expect((await env.DB.prepare("SELECT id FROM notifications WHERE user_id=?").bind(customerId).all()).results).toHaveLength(0);

    const invalidQuote = await send("/api/v1/quotes", "POST", { requestId, amount: -1, estimatedDays: 2 }, artisanToken, ulid());
    expect(invalidQuote.status).toBe(422);
    const wrongRoleQuote = await send("/api/v1/quotes", "POST", { requestId, amount: 4500 }, customerToken, ulid());
    expect(wrongRoleQuote.status).toBe(403);
    const missingQuoteKey = await app.request("/api/v1/quotes", {
      method: "POST",
      headers: { Authorization: "Bearer " + artisanToken, "Content-Type": "application/json" },
      body: JSON.stringify({ requestId, amount: 4500 }),
    }, workerEnv);
    expect(missingQuoteKey.status).toBe(409);

    const quote = await send("/api/v1/quotes", "POST", { requestId, amount: 4500, estimatedDays: 2 }, artisanToken, ulid());
    expect(quote.status).toBe(201);
    const quoteId = (await quote.json() as { id: string }).id;
    const quoteEvent = await env.DB.prepare("SELECT metadata FROM _outbox WHERE event_type='Quotes.Submitted' AND aggregate_id=?")
      .bind(quoteId).first<{ metadata:string|null }>();
    expect(JSON.parse(quoteEvent?.metadata ?? "{}")).toMatchObject({ requestId:quote.headers.get("X-Request-Id") });
    const duplicateQuote = await send("/api/v1/quotes", "POST", { requestId, amount: 4600, estimatedDays: 3 }, artisanToken, ulid());
    expect(duplicateQuote.status).toBe(409);

    const closedRequestResponse = await send("/api/v1/requests", "POST", {
      categoryId, title: "Closed request quote test", description: "A closed request must reject new quotes.", commune: "El Eulma",
    }, customerToken);
    expect(closedRequestResponse.status).toBe(201);
    const closedRequestId = (await closedRequestResponse.json() as { id: string }).id;
    await env.DB.prepare("UPDATE service_requests SET status='accepted' WHERE id=?").bind(closedRequestId).run();
    const closedRequestQuote = await send("/api/v1/quotes", "POST", {
      requestId: closedRequestId, amount: 1200,
    }, artisanToken, ulid());
    expect(closedRequestQuote.status).toBe(404);

    await env.DB.batch([
      env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'artisan',?)").bind(outsiderId, Date.now()),
      env.DB.prepare("UPDATE artisan_profiles SET display_name='Second Artisan',commune='Sétif',approval_status='approved' WHERE user_id=?")
        .bind(outsiderId),
    ]);
    const secondArtisanToken = await token(outsiderId, ["artisan"]);
    const secondQuote = await send("/api/v1/quotes", "POST", { requestId, amount: 4700, estimatedDays: 4 }, secondArtisanToken, ulid());
    expect(secondQuote.status).toBe(201);

    await consumeOutboxNotifications(env.DB, 100);
    const submittedNotice = await env.DB.prepare("SELECT id FROM notifications WHERE user_id=? AND type='Quotes.Submitted'").bind(customerId).first<{ id: string }>();
    expect(submittedNotice).not.toBeNull();
    const listed = await get("/api/v1/quotes/request/" + requestId, customerToken);
    expect(listed.status).toBe(200);
    const listedQuotes = (await listed.json() as { quotes: Array<{ artisan_name: string | null; artisan_commune: string | null }> }).quotes;
    expect(listedQuotes).toHaveLength(2);
    expect(listedQuotes).toEqual(expect.arrayContaining([
      expect.objectContaining({ artisan_name: "Artisan", artisan_commune: "El Eulma" }),
      expect.objectContaining({ artisan_name: "Second Artisan", artisan_commune: "Sétif" }),
    ]));

    const unrelatedCustomerToken = await token(outsiderId, ["customer"]);
    const unauthorizedDecision = await send("/api/v1/quotes/" + quoteId + "/decision", "PATCH", { decision: "accepted" }, unrelatedCustomerToken, ulid());
    expect(unauthorizedDecision.status).toBe(404);
    const artisanDecision = await send("/api/v1/quotes/" + quoteId + "/decision", "PATCH", { decision: "accepted" }, artisanToken, ulid());
    expect(artisanDecision.status).toBe(403);
    const decision = await send("/api/v1/quotes/" + quoteId + "/decision", "PATCH", { decision: "accepted" }, customerToken, ulid());
    expect(decision.status, await decision.clone().text()).toBe(204);
    const staleDecision = await send("/api/v1/quotes/" + quoteId + "/decision", "PATCH", { decision: "rejected" }, customerToken, ulid());
    expect(staleDecision.status).toBe(409);
    const quoteAudit = await env.DB.prepare("SELECT actor_user_id,request_id,metadata_json FROM audit_events WHERE action='quote.decision.recorded' AND target_id=?")
      .bind(quoteId).first<{ actor_user_id: string; request_id: string; metadata_json: string }>();
    expect(quoteAudit?.actor_user_id).toBe(customerId);
    expect(quoteAudit?.request_id).toBeTruthy();
    expect(JSON.parse(quoteAudit?.metadata_json ?? "{}")).toMatchObject({ decision: "accepted" });
    await consumeOutboxNotifications(env.DB, 200);
    const decisionNotice = await env.DB.prepare("SELECT id FROM notifications WHERE user_id=? AND type='Quotes.Decided'").bind(artisanId).first<{ id: string }>();
    const serviceNotice = await env.DB.prepare("SELECT id FROM notifications WHERE user_id=? AND type='Services.Created'").bind(artisanId).first<{ id: string }>();
    expect(decisionNotice).not.toBeNull();
    expect(serviceNotice).not.toBeNull();
    const customerServices = await get("/api/v1/services/me", customerToken);
    expect((await customerServices.json() as { services: unknown[] }).services).toHaveLength(1);
    const service = await env.DB.prepare("SELECT id FROM service_orders WHERE quote_id=?").bind(quoteId).first<{ id: string }>();
    expect(service).not.toBeNull();
    const unauthorizedServiceUpdate = await send("/api/v1/services/" + service!.id + "/status", "PATCH", { status: "in_progress" }, unrelatedCustomerToken, ulid());
    expect(unauthorizedServiceUpdate.status).toBe(404);
    expect((await send("/api/v1/services/" + service!.id + "/status", "PATCH", { status: "in_progress" }, artisanToken, ulid())).status).toBe(204);
    expect((await send("/api/v1/services/" + service!.id + "/status", "PATCH", { status: "completed" }, customerToken, ulid())).status).toBe(204);
    await consumeOutboxNotifications(env.DB, 300);
    const progressNotice = await env.DB.prepare("SELECT id FROM notifications WHERE user_id=? AND type='Services.StatusChanged'").bind(customerId).first<{ id: string }>();
    const completionNotice = await env.DB.prepare("SELECT id FROM notifications WHERE user_id=? AND type='Services.StatusChanged'").bind(artisanId).first<{ id: string }>();
    expect(progressNotice).not.toBeNull();
    expect(completionNotice).not.toBeNull();
    const serviceAudit = await env.DB.prepare("SELECT actor_user_id,request_id FROM audit_events WHERE action='service.status.changed' AND target_id=? ORDER BY created_at")
      .bind(service!.id).all<{ actor_user_id: string; request_id: string }>();
    expect(serviceAudit.results).toHaveLength(2);
    expect(serviceAudit.results.map(row => row.actor_user_id).sort()).toEqual([customerId, artisanId].sort());
    expect(serviceAudit.results.every(row => row.request_id.length > 0)).toBe(true);

    const missingServiceReview = await send("/api/v1/reviews", "POST", { serviceId: ulid(), rating: 5, comment: "Unknown service" }, customerToken);
    expect(missingServiceReview.status).toBe(404);
    expect(missingServiceReview.headers.get("Content-Type")).toContain("application/problem+json");

    const review = await send("/api/v1/reviews", "POST", { serviceId: service!.id, rating: 5, comment: "Excellent work" }, customerToken);
    expect(review.status).toBe(201);
    const ownReviews = await get("/api/v1/reviews/me", customerToken);
    expect((await ownReviews.json() as { reviews: Array<{ service_id: string; rating: number }> }).reviews).toEqual(expect.arrayContaining([expect.objectContaining({ service_id: service!.id, rating: 5 })]));
    const reviews = await get("/api/v1/reviews/artisan/" + artisanId, artisanToken);
    expect((await reviews.json() as { reviews: unknown[] }).reviews).toHaveLength(1);
  });

  it("replays quote rejection and never creates a service order", async () => {
    const createdRequest = await send("/api/v1/requests", "POST", {
      categoryId, title: "Reject quote lifecycle", description: "Rejecting a quote must not create a service order.", commune: "El Eulma",
    }, customerToken);
    expect(createdRequest.status).toBe(201);
    const requestId = (await createdRequest.json() as { id: string }).id;
    const createdQuote = await send("/api/v1/quotes", "POST", {
      requestId, amount: 3200, description: "Quote to reject", estimatedDays: 2,
    }, artisanToken, ulid());
    expect(createdQuote.status).toBe(201);
    const quoteId = (await createdQuote.json() as { id: string }).id;
    const key = ulid();
    const decision = () => send("/api/v1/quotes/" + quoteId + "/decision", "PATCH", { decision: "rejected" }, customerToken, key);
    const first = await decision();
    const replay = await decision();
    expect(first.status).toBe(204);
    expect(replay.status).toBe(204);
    const persistedQuote = await env.DB.prepare("SELECT status FROM quotes WHERE id=?").bind(quoteId).first<{ status: string }>();
    expect(persistedQuote?.status).toBe("rejected");
    const persistedRequest = await env.DB.prepare("SELECT status FROM service_requests WHERE id=?").bind(requestId).first<{ status: string }>();
    expect(persistedRequest?.status).toBe("quoted");
    const serviceOrders = await env.DB.prepare("SELECT COUNT(*) AS total FROM service_orders WHERE quote_id=?").bind(quoteId).first<{ total: number }>();
    expect(serviceOrders?.total).toBe(0);
    const decidedEvents = await env.DB.prepare("SELECT COUNT(*) AS total FROM _outbox WHERE aggregate_id=? AND event_type='Quotes.Decided'").bind(quoteId).first<{ total: number }>();
    expect(decidedEvents?.total).toBe(1);
    const staleAcceptance = await send("/api/v1/quotes/" + quoteId + "/decision", "PATCH", { decision: "accepted" }, customerToken, ulid());
    expect(staleAcceptance.status).toBe(409);
  });

  it("enforces participant messaging and serves notifications", async () => {
    const requestId = "01ARZ3NDEKTSV4RRFFQ69G5FC4";
    const quoteId = "01ARZ3NDEKTSV4RRFFQ69G5FC5";
    const serviceId = "01ARZ3NDEKTSV4RRFFQ69G5FC6";
    await env.DB.batch([
      env.DB.prepare("INSERT INTO service_requests(id,customer_id,category_id,title,description,commune,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)").bind(requestId, customerId, categoryId, "Repair plumbing", "Water leak in the kitchen", "El Eulma", 10, 10),
      env.DB.prepare("INSERT INTO quotes(id,request_id,artisan_id,amount,created_at,updated_at) VALUES(?,?,?,?,?,?)").bind(quoteId, requestId, artisanId, 3000, 10, 10),
      env.DB.prepare("INSERT INTO service_orders(id,request_id,quote_id,customer_id,artisan_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?)").bind(serviceId, requestId, quoteId, customerId, artisanId, 10, 10),
    ]);
    const created = await send("/api/v1/conversations", "POST", { requestId }, customerToken);
    expect(created.status).toBe(201);
    const conversationId = (await created.json() as { id: string }).id;
    await consumeOutboxNotifications(env.DB, 150);
    expect(await env.DB.prepare("SELECT id FROM notifications WHERE user_id=?").bind(customerId).all()).toMatchObject({ results: [] });
    expect((await env.DB.prepare("SELECT id FROM notifications WHERE user_id=?").bind(artisanId).all()).results).toHaveLength(1);
    await env.DB.prepare("DELETE FROM notifications").run();
    expect((await get("/api/v1/conversations", customerToken)).status).toBe(200);
    expect((await get("/api/v1/conversations/" + conversationId + "/messages", customerToken)).status).toBe(200);
    expect((await get("/api/v1/conversations", artisanToken)).status).toBe(200);
    const messageKey = ulid();
    const sent = await send("/api/v1/conversations/" + conversationId + "/messages", "POST", { body: "Bonjour" }, customerToken, messageKey);
    expect(sent.status, await sent.clone().text()).toBe(201);
    const sentBody = await sent.json() as { id: string };
    const replayedMessage = await send("/api/v1/conversations/" + conversationId + "/messages", "POST", { body: "Bonjour" }, customerToken, messageKey);
    expect(replayedMessage.status).toBe(201);
    expect(await replayedMessage.json()).toEqual(sentBody);
    const duplicatePayload = await send("/api/v1/conversations/" + conversationId + "/messages", "POST", { body: "Different payload" }, customerToken, messageKey);
    expect(duplicatePayload.status).toBe(409);
    const persistedMessageCount = await env.DB.prepare("SELECT COUNT(*) AS total FROM messages WHERE conversation_id=? AND sender_id=? AND body='Bonjour'")
      .bind(conversationId, customerId).first<{ total: number }>();
    expect(persistedMessageCount?.total).toBe(1);
    const artisanMessages = await get("/api/v1/conversations/" + conversationId + "/messages", artisanToken);
    expect((await artisanMessages.json() as { messages: Array<{ sender_id: string; body: string }> }).messages)
      .toEqual(expect.arrayContaining([expect.objectContaining({ sender_id: customerId, body: "Bonjour" })]));
    const messageEventsBeforeBlock = await env.DB.prepare("SELECT COUNT(*) AS total FROM _outbox WHERE event_type='Messaging.MessageSent'").first<{ total: number }>();
    await env.DB.prepare("INSERT INTO user_blocks(id,blocker_user_id,blocked_user_id,reason,created_at) VALUES(?,?,?,?,?)")
      .bind("01ARZ3NDEKTSV4RRFFQ69G5FC8", customerId, artisanId, "test", Date.now()).run();
    const blockedMessage = await send("/api/v1/conversations/" + conversationId + "/messages", "POST", { body: "Blocked message" }, artisanToken, ulid());
    expect(blockedMessage.status).toBe(403);
    const messageEventsAfterBlock = await env.DB.prepare("SELECT COUNT(*) AS total FROM _outbox WHERE event_type='Messaging.MessageSent'").first<{ total: number }>();
    expect(messageEventsAfterBlock?.total).toBe(messageEventsBeforeBlock?.total);
    const outsider = await token(adminId, ["admin"]);
    expect((await get("/api/v1/conversations/" + conversationId + "/messages", outsider)).status).toBe(403);
    const unrelatedCustomer = await token(outsiderId, ["customer"]);
    expect((await get("/api/v1/conversations/" + conversationId + "/messages", unrelatedCustomer)).status).toBe(404);

    await env.DB.batch([
      env.DB.prepare("INSERT INTO _outbox(id,aggregate_id,aggregate_type,event_type,schema_version,partition_key,payload,created_at) VALUES(?,?,?,?,?,?,?,?)")
        .bind("01ARZ3NDEKTSV4RRFFQ69G5FC7", conversationId, "Conversation", "Messaging.MessageSent", 1, customerId, JSON.stringify({ recipientId: customerId }), 100),
      env.DB.prepare("INSERT INTO _outbox(id,aggregate_id,aggregate_type,event_type,schema_version,partition_key,payload,created_at) VALUES(?,?,?,?,?,?,?,?)")
        .bind("01ARZ3NDEKTSV4RRFFQ69G5FC8", conversationId, "Conversation", "Messaging.MessageSent", 1, artisanId, JSON.stringify({ recipientId: artisanId }), 101),
    ]);
    await consumeOutboxNotifications(env.DB, 200);
    const customerNotifications = await get("/api/v1/notifications", customerToken);
    const artisanNotifications = await get("/api/v1/notifications", artisanToken);
    expect(customerNotifications.status).toBe(200);
    expect(artisanNotifications.status).toBe(200);
    const customerRows = (await customerNotifications.json() as { notifications: Array<{ id: string; user_id: string }> }).notifications;
    const artisanRows = (await artisanNotifications.json() as { notifications: Array<{ id: string; user_id: string }> }).notifications;
    expect(customerRows.length).toBe(1); // Explicit message event addressed to the customer.
    expect(artisanRows.length).toBe(2); // Actual message plus the explicit message event.
    expect(customerRows.every(row => row.user_id === customerId)).toBe(true);
    expect(artisanRows.every(row => row.user_id === artisanId)).toBe(true);
    const customerNotice = customerRows[0]!;
    const artisanNotice = artisanRows[0]!;
    expect((await send("/api/v1/notifications/" + artisanNotice.id + "/read", "PATCH", {}, customerToken)).status).toBe(204);
    const untouched = await env.DB.prepare("SELECT read_at FROM notifications WHERE id=?").bind(artisanNotice.id).first<{ read_at: number | null }>();
    expect(untouched?.read_at).toBeNull();
    expect((await send("/api/v1/notifications/" + customerNotice.id + "/read", "PATCH", {}, customerToken)).status).toBe(204);
  });

  it("creates and lists moderation cases with admin authorization", async () => {
    const report = await send("/api/v1/admin/moderation", "POST", { targetType: "user", targetId: customerId, reason: "Review account for policy issue" }, adminToken);
    expect(report.status).toBe(201);
    const cases = await get("/api/v1/admin/moderation", adminToken);
    expect((await cases.json() as { cases: unknown[] }).cases).toHaveLength(1);
    const auditEvents = await get("/api/v1/admin/audit-events", adminToken);
    expect(auditEvents.status).toBe(200);
    expect((await auditEvents.json() as { items: Array<{ action: string; target_id: string; request_id: string }> }).items)
      .toEqual(expect.arrayContaining([expect.objectContaining({ action: "moderation.reported", target_id: customerId, request_id: expect.any(String) })]));
    expect((await get("/api/v1/admin/audit-events", customerToken)).status).toBe(403);
    expect((await send("/api/v1/admin/moderation", "POST", { targetType: "user", targetId: customerId, reason: "Report" }, customerToken)).status).toBe(403);
  });
});
