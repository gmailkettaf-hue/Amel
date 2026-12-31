import { Hono } from "hono";
import { ulid } from "ulid";
import { z } from "zod";
import { ConflictError, NotFoundError } from "@amal/errors";
import { publishOutboxIfChanged } from "@amal/events";
import { quoteDecisionSchema, type QuoteDecisionInput } from "@amal/schemas";
import { requireUlidParam, validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth } from "../accounts";
import { getRequestForQuote, prepareRequestStatusUpdate } from "../requests";
import { createServiceOrder } from "../services";
import { prepareAuditEvent } from "../../audit";
import { assertIdempotencyReplayStatus, findIdempotencyReplay, idempotencyInsertIfChanged, readIdempotencyKey } from "../../idempotency";
import { executeQuoteBatch } from "./services/transaction.service";

type QuoteDecision = z.infer<typeof quoteDecisionSchema>;

export function registerQuoteDecisionRoutes(app: Hono<AppEnv>): void {
  app.patch(
    "/api/v1/quotes/:id/decision",
    accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer"]),
    accountsAuth.requirePermission("customers:profile:manage"),
    validateInput(quoteDecisionSchema),
    async c => {
      const userId = c.get("auth").userId;
      const key = readIdempotencyKey(c.req.header("Idempotency-Key"));
      const quoteId = requireUlidParam(c, "id");
      const decisionInput = c.get("validatedInput") as QuoteDecision;
      const module = "quotes.decide:" + quoteId;
      const replay = await findIdempotencyReplay(c.env.DB, { key, userId, module, payload: decisionInput });
      if (replay) { assertIdempotencyReplayStatus(replay, 204); return c.body(null, 204); }

      const quote = await c.env.DB.prepare("SELECT request_id,artisan_id,status FROM quotes WHERE id=?")
        .bind(quoteId).first<{ request_id: string; artisan_id: string; status: string }>();
      if (!quote) throw new NotFoundError("Quote not found");
      const request = await getRequestForQuote(c.env.DB, quote.request_id);
      if (!request || request.customer_id !== userId) throw new NotFoundError("Quote not found");
      if (quote.status !== "pending" || (request.status !== "open" && request.status !== "quoted")) {
        throw new ConflictError("Quote is no longer pending");
      }

      const decision = decisionInput.decision, now = Date.now();
      const statements: D1PreparedStatement[] = [
        prepareRequestStatusUpdate(c.env.DB, request.id, decision === "accepted" ? "accepted" : "quoted", now),
        c.env.DB.prepare("UPDATE quotes SET status=?,updated_at=? WHERE id=? AND status='pending' AND changes()=1").bind(decision, now, quoteId),
        prepareAuditEvent(c.env.DB, { actorUserId: userId, action: "quote.decision.recorded", targetType: "quote", targetId: quoteId,
          requestId: c.get("requestId"), metadata: { decision, requestId: request.id }, createdAt: now, onlyIfPreviousChanged: true }),
      ];
      if (decision === "accepted") {
        const serviceId = ulid();
        statements.push(createServiceOrder(c.env.DB, { id: serviceId, requestId: request.id, quoteId,
          customerId: request.customer_id, artisanId: quote.artisan_id, now }));
        statements.push(...publishOutboxIfChanged(c.env.DB, {
          id: ulid(), aggregateId: serviceId, aggregateType: "ServiceOrder", eventType: "Services.Created", schemaVersion: 1,
          partitionKey: quote.artisan_id,
          payload: { serviceId, requestId: request.id, customerId: request.customer_id, artisanId: quote.artisan_id, recipientId: quote.artisan_id },
          metadata: { requestId: c.get("requestId") }, createdAt: now,
        }));
      }
      statements.push(...publishOutboxIfChanged(c.env.DB, {
        id: ulid(), aggregateId: quoteId, aggregateType: "Quote", eventType: "Quotes.Decided", schemaVersion: 1,
        partitionKey: quote.artisan_id,
        payload: { quoteId, requestId: request.id, decision, customerId: request.customer_id, artisanId: quote.artisan_id, recipientId: quote.artisan_id },
        metadata: { requestId: c.get("requestId") }, createdAt: now,
      }));
      statements.push(idempotencyInsertIfChanged(c.env.DB, { key, userId, module, payload: decisionInput, response: null, statusCode: 204, now }));

      let results: D1Result[];
      try { results = await executeQuoteBatch(c.env.DB, statements); }
      catch (error) {
        const concurrentReplay = await findIdempotencyReplay(c.env.DB, { key, userId, module, payload: decisionInput });
        if (concurrentReplay) { assertIdempotencyReplayStatus(concurrentReplay, 204); return c.body(null, 204); }
        throw error;
      }
      if (results[0]?.meta.changes !== 1) {
        const concurrentReplay = await findIdempotencyReplay(c.env.DB, { key, userId, module, payload: decisionInput });
        if (concurrentReplay) { assertIdempotencyReplayStatus(concurrentReplay, 204); return c.body(null, 204); }
        throw new ConflictError("Request has already been decided or the quote is no longer pending");
      }
      return c.body(null, 204);
    },
  );
}
