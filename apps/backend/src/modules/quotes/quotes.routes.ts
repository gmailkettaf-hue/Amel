import { Hono } from "hono";
import { ulid } from "ulid";
import { z } from "zod";
import { ConflictError, ForbiddenError, NotFoundError } from "@amal/errors";
import { publishOutbox, publishOutboxIfChanged } from "@amal/events";
import { emptyInputSchema, quoteCreateSchema, quoteDecisionSchema, type QuoteCreate } from "@amal/schemas";
import { requireUlidParam, validateInput } from "../../http";
import type { AppEnv } from "../../types";
import { accountsAuth } from "../accounts";
import { getArtisanPublicIdentity, getArtisanPublicIdentities } from "../artisans";
import { getRequestForQuote, prepareRequestStatusUpdate } from "../requests";
import { createServiceOrder } from "../services";
import { prepareAuditEvent } from "../../audit";
import {
  assertIdempotencyReplayStatus,
  findIdempotencyReplay,
  idempotencyInsert,
  idempotencyInsertIfChanged,
  parseIdempotencyReplay,
  readIdempotencyKey,
} from "../../idempotency";
import { executeQuoteBatch } from "./services/transaction.service";

const quoteReplaySchema = z.object({
  id: z.string().regex(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/),
  status: z.literal("pending"),
}).strict();

type QuoteDecision = z.infer<typeof quoteDecisionSchema>;

export function registerQuoteRoutes(app: Hono<AppEnv>): void {
  const base = "/api/v1/quotes";

  app.post(
    base,
    accountsAuth.requireAuth(),
    accountsAuth.requireRole(["artisan"]),
    accountsAuth.requirePermission("artisans:profile:manage"),
    validateInput(quoteCreateSchema),
    async c => {
      const input = c.get("validatedInput") as QuoteCreate;
      const userId = c.get("auth").userId;
      const artisanIdentity = await getArtisanPublicIdentity(c.env.DB, userId);
      if (!artisanIdentity) {
        throw new ForbiddenError("Artisan profile must be approved before submitting quotes");
      }

      const key = readIdempotencyKey(c.req.header("Idempotency-Key"));
      const replay = await findIdempotencyReplay(c.env.DB, {
        key,
        userId,
        module: "quotes.submit",
        payload: input,
      });
      if (replay) {
        return c.json(parseIdempotencyReplay(replay, quoteReplaySchema, 201), 201);
      }

      const request = await getRequestForQuote(c.env.DB, input.requestId);
      if (!request || !["open", "quoted"].includes(request.status)) {
        throw new NotFoundError("Request not found");
      }

      const existing = await c.env.DB.prepare(
        "SELECT id FROM quotes WHERE request_id=? AND artisan_id=?",
      ).bind(input.requestId, userId).first<{ id: string }>();
      if (existing) {
        throw new ConflictError("You have already submitted a quote for this request");
      }

      const id = ulid();
      const now = Date.now();
      try {
        await executeQuoteBatch(c.env.DB, [
          c.env.DB.prepare(
            "INSERT INTO quotes(id,request_id,artisan_id,amount,description,estimated_days,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
          ).bind(
            id,
            input.requestId,
            userId,
            input.amount,
            input.description ?? null,
            input.estimatedDays ?? null,
            now,
            now,
          ),
          ...publishOutbox(c.env.DB, {
            id: ulid(),
            aggregateId: id,
            aggregateType: "Quote",
            eventType: "Quotes.Submitted",
            schemaVersion: 1,
            partitionKey: input.requestId,
            payload: {
              quoteId: id,
              requestId: input.requestId,
              artisanId: userId,
              customerId: request.customer_id,
              recipientId: request.customer_id,
            },
            metadata: { requestId: c.get("requestId") },
            createdAt: now,
          }),
          idempotencyInsert(c.env.DB, {
            key,
            userId,
            module: "quotes.submit",
            payload: input,
            response: { id, status: "pending" },
            statusCode: 201,
            now,
          }),
        ]);
      } catch (error) {
        const concurrentReplay = await findIdempotencyReplay(c.env.DB, {
          key,
          userId,
          module: "quotes.submit",
          payload: input,
        });
        if (concurrentReplay) {
          return c.json(parseIdempotencyReplay(concurrentReplay, quoteReplaySchema, 201), 201);
        }
        throw error;
      }

      return c.json({ id, status: "pending" }, 201);
    },
  );

  app.get(
    base + "/request/:requestId",
    accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer"]),
    accountsAuth.requirePermission("customers:profile:manage"),
    validateInput(emptyInputSchema, "none"),
    async c => {
      const request = await getRequestForQuote(c.env.DB, requireUlidParam(c, "requestId"));
      if (!request || request.customer_id !== c.get("auth").userId) {
        throw new NotFoundError("Request not found");
      }

      const rows = await c.env.DB.prepare(
        "SELECT id,artisan_id,amount,currency,description,estimated_days,status,created_at FROM quotes WHERE request_id=? ORDER BY created_at",
      ).bind(request.id).all<{
        id: string;
        artisan_id: string;
        amount: number;
        currency: string;
        description: string | null;
        estimated_days: number | null;
        status: string;
        created_at: number;
      }>();
      const identities = await getArtisanPublicIdentities(
        c.env.DB,
        rows.results.map(quote => quote.artisan_id),
      );
      const quotes = rows.results.map(quote => {
        const identity = identities.get(quote.artisan_id);
        return {
          ...quote,
          artisan_name: identity?.displayName ?? null,
          artisan_commune: identity?.commune ?? null,
        };
      });

      return c.json({ quotes });
    },
  );

  app.patch(
    base + "/:id/decision",
    accountsAuth.requireAuth(),
    accountsAuth.requireRole(["customer"]),
    accountsAuth.requirePermission("customers:profile:manage"),
    validateInput(quoteDecisionSchema),
    async c => {
      const userId = c.get("auth").userId;
      const key = readIdempotencyKey(c.req.header("Idempotency-Key"));
      const quoteId = requireUlidParam(c, "id");
      const decisionInput = c.get("validatedInput") as QuoteDecision;
      const replay = await findIdempotencyReplay(c.env.DB, {
        key,
        userId,
        module: "quotes.decide:" + quoteId,
        payload: decisionInput,
      });
      if (replay) {
        assertIdempotencyReplayStatus(replay, 204);
        return c.body(null, 204);
      }

      const quote = await c.env.DB.prepare(
        "SELECT request_id,artisan_id,status FROM quotes WHERE id=?",
      ).bind(quoteId).first<{
        request_id: string;
        artisan_id: string;
        status: string;
      }>();
      if (!quote) throw new NotFoundError("Quote not found");

      const request = await getRequestForQuote(c.env.DB, quote.request_id);
      if (!request || request.customer_id !== userId) {
        throw new NotFoundError("Quote not found");
      }
      if (
        quote.status !== "pending" ||
        (request.status !== "open" && request.status !== "quoted")
      ) {
        throw new ConflictError("Quote is no longer pending");
      }

      const decision = decisionInput.decision;
      const now = Date.now();
      const statements: D1PreparedStatement[] = [
        prepareRequestStatusUpdate(
          c.env.DB,
          request.id,
          decision === "accepted" ? "accepted" : "quoted",
          now,
        ),
        c.env.DB.prepare(
          "UPDATE quotes SET status=?,updated_at=? WHERE id=? AND status='pending' AND changes()=1",
        ).bind(decision, now, quoteId),
        prepareAuditEvent(c.env.DB, {
          actorUserId: userId,
          action: "quote.decision.recorded",
          targetType: "quote",
          targetId: quoteId,
          requestId: c.get("requestId"),
          metadata: { decision, requestId: request.id },
          createdAt: now,
          onlyIfPreviousChanged: true,
        }),
      ];

      if (decision === "accepted") {
        const serviceId = ulid();
        statements.push(createServiceOrder(c.env.DB, {
          id: serviceId,
          requestId: request.id,
          quoteId,
          customerId: request.customer_id,
          artisanId: quote.artisan_id,
          now,
        }));
        statements.push(...publishOutboxIfChanged(c.env.DB, {
          id: ulid(),
          aggregateId: serviceId,
          aggregateType: "ServiceOrder",
          eventType: "Services.Created",
          schemaVersion: 1,
          partitionKey: quote.artisan_id,
          payload: {
            serviceId,
            requestId: request.id,
            customerId: request.customer_id,
            artisanId: quote.artisan_id,
            recipientId: quote.artisan_id,
          },
          metadata: { requestId: c.get("requestId") },
          createdAt: now,
        }));
      }

      statements.push(...publishOutboxIfChanged(c.env.DB, {
        id: ulid(),
        aggregateId: quoteId,
        aggregateType: "Quote",
        eventType: "Quotes.Decided",
        schemaVersion: 1,
        partitionKey: quote.artisan_id,
        payload: {
          quoteId,
          requestId: request.id,
          decision,
          customerId: request.customer_id,
          artisanId: quote.artisan_id,
          recipientId: quote.artisan_id,
        },
        metadata: { requestId: c.get("requestId") },
        createdAt: now,
      }));
      statements.push(idempotencyInsertIfChanged(c.env.DB, {
        key,
        userId,
        module: "quotes.decide:" + quoteId,
        payload: decisionInput,
        response: null,
        statusCode: 204,
        now,
      }));

      let results: D1Result[];
      try {
        results = await executeQuoteBatch(c.env.DB, statements);
      } catch (error) {
        const concurrentReplay = await findIdempotencyReplay(c.env.DB, {
          key,
          userId,
          module: "quotes.decide:" + quoteId,
          payload: decisionInput,
        });
        if (concurrentReplay) {
          assertIdempotencyReplayStatus(concurrentReplay, 204);
          return c.body(null, 204);
        }
        throw error;
      }

      if (results[0]?.meta.changes !== 1) {
        const concurrentReplay = await findIdempotencyReplay(c.env.DB, {
          key,
          userId,
          module: "quotes.decide:" + quoteId,
          payload: decisionInput,
        });
        if (concurrentReplay) {
          assertIdempotencyReplayStatus(concurrentReplay, 204);
          return c.body(null, 204);
        }
        throw new ConflictError("Request has already been decided or the quote is no longer pending");
      }

      return c.body(null, 204);
    },
  );
}
