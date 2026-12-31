import { executeServiceBatch } from "./services/transaction.service";
import { ConflictError } from "@amal/errors";
import { Hono } from "hono";
import { ulid } from "ulid";
import { publishOutboxIfChanged } from "@amal/events";
import { emptyInputSchema, serviceStatusSchema } from "@amal/schemas";
import { requireUlidParam, validateInput } from "../../http";
import { accountsAuth } from "../accounts";
import type { AppEnv } from "../../types";
import { assertIdempotencyReplayStatus, findIdempotencyReplay, idempotencyInsertIfChanged, readIdempotencyKey } from "../../idempotency";
import { prepareAuditEvent } from "../../audit";

export function registerServiceRoutes(app: Hono<AppEnv>) {
  const base = "/api/v1/services";
  const auth = accountsAuth.requireAuth();
  const role = accountsAuth.requireRole(["customer", "artisan"]);
  const permission = accountsAuth.requirePermission("accounts:read:self");
  app.get(base + "/me", auth, role, permission, validateInput(emptyInputSchema, "none"), async c => {
    const userId = c.get("auth").userId ?? "";
    const rows = await c.env.DB.prepare("SELECT * FROM service_orders WHERE customer_id=? OR artisan_id=? ORDER BY created_at DESC LIMIT 100").bind(userId, userId).all();
    return c.json({ services: rows.results });
  });
  app.patch(base + "/:id/status", auth, role, permission, validateInput(serviceStatusSchema), async c => {
    const userId = c.get("auth").userId ?? "";
    const id = requireUlidParam(c, "id");
    const key = readIdempotencyKey(c.req.header("Idempotency-Key"));
    const statusInput = c.get("validatedInput") as { status: string };
    const replay = await findIdempotencyReplay(c.env.DB, { key, userId, module: "services.status:" + id, payload: statusInput });
    if (replay) { assertIdempotencyReplayStatus(replay, 204); return c.body(null, 204); }
    const service = await c.env.DB.prepare("SELECT id,customer_id,artisan_id,status FROM service_orders WHERE id=? AND (customer_id=? OR artisan_id=?)").bind(id, userId, userId).first<{ id: string; customer_id: string; artisan_id: string; status: string }>();
    if (!service) return c.json({ status: 404, title: "Service not found" }, 404);
    const status = statusInput.status;
    const isArtisan = service.artisan_id === userId;
    const isCustomer = service.customer_id === userId;
    const expectedStatus =
      status === "in_progress" && isArtisan ? "scheduled" :
      status === "completed" && isCustomer ? "in_progress" :
      status === "cancelled" && (isArtisan || isCustomer) && ["scheduled", "in_progress"].includes(service.status) ? service.status :
      null;
    if (!expectedStatus) {
      if ((status === "in_progress" && !isArtisan) || (status === "completed" && !isCustomer)) {
        return c.json({ status: 403, title: "Forbidden" }, 403);
      }
      throw new ConflictError("Invalid service status transition");
    }
    const now = Date.now();
    let results: D1Result[];
    try {
      results = await executeServiceBatch(c.env.DB, [
      c.env.DB.prepare("UPDATE service_orders SET status=?,updated_at=?,started_at=CASE WHEN ?='in_progress' THEN ? ELSE started_at END,completed_at=CASE WHEN ?='completed' THEN ? ELSE completed_at END WHERE id=? AND status=?")
        .bind(status, now, status, now, status, now, id, expectedStatus),
      prepareAuditEvent(c.env.DB, { actorUserId: userId, action: "service.status.changed", targetType: "service_order", targetId: id, requestId: c.get("requestId"), metadata: { previousStatus: service.status, nextStatus: status }, createdAt: now, onlyIfPreviousChanged: true }),
      ...publishOutboxIfChanged(c.env.DB, { id: ulid(), aggregateId: id, aggregateType: "ServiceOrder", eventType: "Services.StatusChanged", schemaVersion: 1, partitionKey: id, payload: { serviceId: id, status, recipientId: isArtisan ? service.customer_id : service.artisan_id }, metadata:{requestId:c.get("requestId")},createdAt: now }),
      idempotencyInsertIfChanged(c.env.DB, { key, userId, module: "services.status:" + id, payload: statusInput, response: null, statusCode: 204, now }),
      ]);
    } catch (error) {
      const concurrentReplay = await findIdempotencyReplay(c.env.DB, { key, userId, module: "services.status:" + id, payload: statusInput });
      if (concurrentReplay) { assertIdempotencyReplayStatus(concurrentReplay, 204); return c.body(null, 204); }
      throw error;
    }
    if (results[0]?.meta.changes !== 1) throw new ConflictError("Service was updated concurrently; reload before trying again");
    return c.body(null, 204);
  });
}
