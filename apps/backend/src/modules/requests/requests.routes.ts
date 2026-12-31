import { Hono } from "hono";
import { z } from "zod";
import { NotFoundError } from "@amal/errors";
import { ulid } from "ulid";
import { publishOutbox } from "@amal/events";
import { emptyInputSchema, requestCreateSchema, type RequestCreate } from "@amal/schemas";
import { requireUlidParam, validateInput } from "../../http";
import { accountsAuth } from "../accounts";
import type { AppEnv } from "../../types";
import { findIdempotencyReplay, idempotencyInsert, parseIdempotencyReplay, readIdempotencyKey } from "../../idempotency";
import { executeRequestBatch } from "./services/transaction.service";

const requestReplaySchema = z.object({ id: z.string().regex(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/), status: z.literal("open") }).strict();

export function registerRequestRoutes(app: Hono<AppEnv>) {
  const base = "/api/v1/requests";
  const auth = accountsAuth.requireAuth();
  const customer = accountsAuth.requireRole(["customer"]);
  const artisan = accountsAuth.requireRole(["artisan"]);
  const customerPermission = accountsAuth.requirePermission("customers:profile:manage");
  const artisanPermission = accountsAuth.requirePermission("artisans:profile:manage");

  app.post(
    base,
    auth,
    customer,
    customerPermission,
    validateInput(requestCreateSchema),
    async c => {
      const input = c.get("validatedInput") as RequestCreate;
      const userId = c.get("auth").userId;
      const key = readIdempotencyKey(c.req.header("Idempotency-Key"));
      const replay = await findIdempotencyReplay(c.env.DB, {
        key,
        userId,
        module: "requests.create",
        payload: input,
      });
      if (replay) return c.json(parseIdempotencyReplay(replay, requestReplaySchema, 201), 201);

      const id = ulid();
      const now = Date.now();
      const response = { id, status: "open" as const };
      try {
        await executeRequestBatch(c.env.DB, [
          c.env.DB.prepare(
            "INSERT INTO service_requests(id,customer_id,category_id,item_id,title,description,commune,latitude,longitude,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
          ).bind(
            id,
            userId,
            input.categoryId,
            input.itemId ?? null,
            input.title,
            input.description,
            input.commune,
            input.latitude ?? null,
            input.longitude ?? null,
            now,
            now,
          ),
          ...publishOutbox(c.env.DB, {
            id: ulid(),
            aggregateId: id,
            aggregateType: "ServiceRequest",
            eventType: "Requests.Created",
            schemaVersion: 1,
            partitionKey: userId,
            payload: { requestId: id, customerId: userId },
            metadata:{requestId:c.get("requestId")},createdAt: now,
          }),
          idempotencyInsert(c.env.DB, {
            key,
            userId,
            module: "requests.create",
            payload: input,
            response,
            statusCode: 201,
            now,
          }),
        ]);
      } catch (error) {
        // A concurrent retry can win the unique idempotency-key insert.
        // Replay its committed response instead of creating a second request.
        const concurrentReplay = await findIdempotencyReplay(c.env.DB, {
          key,
          userId,
          module: "requests.create",
          payload: input,
        });
        if (concurrentReplay) {
          return c.json(parseIdempotencyReplay(concurrentReplay, requestReplaySchema, 201), 201);
        }
        throw error;
      }
      return c.json(response, 201);
    },
  );

  app.get(
    base + "/me",
    auth,
    customer,
    customerPermission,
    validateInput(emptyInputSchema, "none"),
    async c => {
      const result = await c.env.DB.prepare(
        "SELECT * FROM service_requests WHERE customer_id=? ORDER BY created_at DESC LIMIT 100",
      ).bind(c.get("auth").userId).all();
      return c.json({ requests: result.results });
    },
  );

  app.get(
    base + "/open",
    auth,
    artisan,
    artisanPermission,
    validateInput(emptyInputSchema, "none"),
    async c => {
      const result = await c.env.DB.prepare(
        "SELECT id,category_id,title,description,commune,created_at,status FROM service_requests WHERE status IN ('open','quoted') ORDER BY created_at DESC LIMIT 100",
      ).all();
      return c.json({ requests: result.results });
    },
  );

  app.get(
    base + "/:id",
    auth,
    accountsAuth.requireRole(["customer", "artisan"]),
    accountsAuth.requirePermission("accounts:read:self"),
    validateInput(emptyInputSchema, "none"),
    async c => {
      const userId = c.get("auth").userId;
      const canViewOpen = c.get("auth").roles.includes("artisan");
      const request = await c.env.DB.prepare(
        "SELECT id,category_id,item_id,title,description,commune,latitude,longitude,status,created_at,updated_at FROM service_requests WHERE id=? AND (customer_id=? OR (status IN ('open','quoted') AND ?=1)) LIMIT 1",
      ).bind(requireUlidParam(c, "id"), userId, canViewOpen ? 1 : 0).first();
      if (!request) throw new NotFoundError("Request not found");
      return c.json({ request });
    },
  );
}
