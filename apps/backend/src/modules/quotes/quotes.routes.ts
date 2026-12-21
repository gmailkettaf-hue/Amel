import { Hono } from "hono";
import { ulid } from "ulid";
import { ConflictError } from "@amal/errors";
import { publishOutbox } from "@amal/events";
import { emptyInputSchema, quoteCreateSchema, quoteDecisionSchema, type QuoteCreate } from "@amal/schemas";
import { validateInput } from "../../http";
import { accountsAuth } from "../accounts";
import { getRequestForQuote, prepareRequestStatusUpdate } from "../requests";
import { createServiceOrder } from "../services";
import { executeQuoteBatch } from "./services/transaction.service";
import type { AppEnv } from "../../types";

export function registerQuoteRoutes(app: Hono<AppEnv>) {
  const base = "/api/v1/quotes";
  app.post(base, accountsAuth.requireAuth(), accountsAuth.requireRole(["artisan"]), accountsAuth.requirePermission("artisans:profile:manage"), validateInput(quoteCreateSchema), async c => {
    const input = c.get("validatedInput") as QuoteCreate;
    const userId = c.get("auth").userId ?? "";
    const request = await getRequestForQuote(c.env.DB, input.requestId);
    if (!request || !["open", "quoted"].includes(request.status)) return c.json({ status: 404, title: "Request not found" }, 404);
    const id = ulid(), now = Date.now();
    await executeQuoteBatch(c.env.DB, [
      c.env.DB.prepare("INSERT INTO quotes(id,request_id,artisan_id,amount,description,estimated_days,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)").bind(id, input.requestId, userId, input.amount, input.description ?? null, input.estimatedDays ?? null, now, now),
      ...publishOutbox(c.env.DB, { id: ulid(), aggregateId: id, aggregateType: "Quote", eventType: "Quotes.Submitted", schemaVersion: 1, partitionKey: input.requestId, payload: { quoteId: id, requestId: input.requestId, artisanId: userId, customerId: request.customer_id }, createdAt: now }),
    ]);
    return c.json({ id, status: "pending" }, 201);
  });
  app.get(base + "/request/:requestId", accountsAuth.requireAuth(), accountsAuth.requireRole(["customer"]), accountsAuth.requirePermission("customers:profile:manage"), validateInput(emptyInputSchema, "none"), async c => {
    const request = await getRequestForQuote(c.env.DB, c.req.param("requestId") ?? "");
    if (!request || request.customer_id !== c.get("auth").userId) return c.json({ status: 404, title: "Request not found" }, 404);
    const rows = await c.env.DB.prepare("SELECT id,artisan_id,amount,currency,description,estimated_days,status,created_at FROM quotes WHERE request_id=? ORDER BY created_at").bind(request.id).all();
    return c.json({ quotes: rows.results });
  });
  app.patch(base + "/:id/decision", accountsAuth.requireAuth(), accountsAuth.requireRole(["customer"]), accountsAuth.requirePermission("customers:profile:manage"), validateInput(quoteDecisionSchema), async c => {
    const quoteId = c.req.param("id") ?? "";
    const quote = await c.env.DB.prepare("SELECT request_id,artisan_id,status FROM quotes WHERE id=?").bind(quoteId).first<{ request_id: string; artisan_id: string; status: string }>();
    if (!quote) return c.json({ status: 404, title: "Quote not found" }, 404);
    const request = await getRequestForQuote(c.env.DB, quote.request_id);
    if (!request || request.customer_id !== c.get("auth").userId) return c.json({ status: 404, title: "Quote not found" }, 404);
    if (quote.status !== "pending" || (request.status !== "open" && request.status !== "quoted")) throw new ConflictError("Quote is no longer pending");
    const decision = (c.get("validatedInput") as { decision: "accepted" | "rejected" }).decision;
    const now = Date.now();
    const statements: D1PreparedStatement[] = [
      c.env.DB.prepare("UPDATE quotes SET status=?,updated_at=? WHERE id=? AND status='pending'").bind(decision, now, quoteId),
      prepareRequestStatusUpdate(c.env.DB, request.id, decision === "accepted" ? "accepted" : "quoted", now),
    ];
    if (decision === "accepted") {
      const serviceId = ulid();
      statements.push(createServiceOrder(c.env.DB, { id: serviceId, requestId: request.id, quoteId, customerId: request.customer_id, artisanId: quote.artisan_id, now }));
      statements.push(...publishOutbox(c.env.DB, { id: ulid(), aggregateId: serviceId, aggregateType: "ServiceOrder", eventType: "Services.Created", schemaVersion: 1, partitionKey: quote.artisan_id, payload: { serviceId, requestId: request.id, customerId: request.customer_id, artisanId: quote.artisan_id }, createdAt: now }));
    }
    statements.push(...publishOutbox(c.env.DB, { id: ulid(), aggregateId: quoteId, aggregateType: "Quote", eventType: "Quotes.Decided", schemaVersion: 1, partitionKey: quote.artisan_id, payload: { quoteId, requestId: request.id, decision, customerId: request.customer_id, artisanId: quote.artisan_id }, createdAt: now }));
    await executeQuoteBatch(c.env.DB, statements);
    return c.body(null, 204);
  });
}
