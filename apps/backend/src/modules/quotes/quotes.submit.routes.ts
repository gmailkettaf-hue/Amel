import { Hono } from "hono";
import { ulid } from "ulid";
import { z } from "zod";
import { ConflictError, ForbiddenError, NotFoundError } from "@amal/errors";
import { publishOutbox } from "@amal/events";
import { quoteCreateSchema, type QuoteCreate } from "@amal/schemas";
import { validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth } from "../accounts";
import { getArtisanPublicIdentity } from "../artisans";
import { getRequestForQuote } from "../requests";
import { findIdempotencyReplay, idempotencyInsert, parseIdempotencyReplay, readIdempotencyKey } from "../../idempotency";
import { executeQuoteBatch } from "./services/transaction.service";

const quoteReplaySchema = z.object({
  id: z.string().regex(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/),
  status: z.literal("pending"),
}).strict();

export function registerQuoteSubmissionRoutes(app: Hono<AppEnv>): void {
  app.post(
    "/api/v1/quotes",
    accountsAuth.requireAuth(),
    accountsAuth.requireRole(["artisan"]),
    accountsAuth.requirePermission("artisans:profile:manage"),
    validateInput(quoteCreateSchema),
    async c => {
      const input = c.get("validatedInput") as QuoteCreate;
      const userId = c.get("auth").userId;
      const artisanIdentity = await getArtisanPublicIdentity(c.env.DB, userId);
      if (!artisanIdentity) throw new ForbiddenError("Artisan profile must be approved before submitting quotes");

      const key = readIdempotencyKey(c.req.header("Idempotency-Key"));
      const replay = await findIdempotencyReplay(c.env.DB, { key, userId, module: "quotes.submit", payload: input });
      if (replay) return c.json(parseIdempotencyReplay(replay, quoteReplaySchema, 201), 201);

      const request = await getRequestForQuote(c.env.DB, input.requestId);
      if (!request || !["open", "quoted"].includes(request.status)) throw new NotFoundError("Request not found");
      const existing = await c.env.DB.prepare("SELECT id FROM quotes WHERE request_id=? AND artisan_id=?")
        .bind(input.requestId, userId).first<{ id: string }>();
      if (existing) throw new ConflictError("You have already submitted a quote for this request");

      const id = ulid(), now = Date.now();
      try {
        await executeQuoteBatch(c.env.DB, [
          c.env.DB.prepare("INSERT INTO quotes(id,request_id,artisan_id,amount,description,estimated_days,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)")
            .bind(id, input.requestId, userId, input.amount, input.description ?? null, input.estimatedDays ?? null, now, now),
          ...publishOutbox(c.env.DB, {
            id: ulid(), aggregateId: id, aggregateType: "Quote", eventType: "Quotes.Submitted", schemaVersion: 1,
            partitionKey: input.requestId,
            payload: { quoteId: id, requestId: input.requestId, artisanId: userId, customerId: request.customer_id, recipientId: request.customer_id },
            metadata: { requestId: c.get("requestId") }, createdAt: now,
          }),
          idempotencyInsert(c.env.DB, { key, userId, module: "quotes.submit", payload: input,
            response: { id, status: "pending" }, statusCode: 201, now }),
        ]);
      } catch (error) {
        const concurrentReplay = await findIdempotencyReplay(c.env.DB, { key, userId, module: "quotes.submit", payload: input });
        if (concurrentReplay) return c.json(parseIdempotencyReplay(concurrentReplay, quoteReplaySchema, 201), 201);
        throw error;
      }
      return c.json({ id, status: "pending" }, 201);
    },
  );
}
