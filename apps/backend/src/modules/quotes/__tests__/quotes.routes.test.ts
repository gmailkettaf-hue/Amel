import { beforeEach, describe, expect, it } from "vitest";
import { env } from "cloudflare:test";
import { app } from "../../../index";
import type { Env } from "../../../types";
import { idempotencyInsertIfChanged } from "../../../idempotency";

const workerEnv: Env = {
  DB: env.DB,
  APP_ENV: "test",
  JWT_SECRET: "workers-vitest-test-secret-32-characters-minimum",
  AUTH_PEPPER: "workers-vitest-test-pepper-32-characters-minimum",
};

async function clearDatabase() {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM messages"),
    env.DB.prepare("DELETE FROM conversations"),
    env.DB.prepare("DELETE FROM reviews"),
    env.DB.prepare("DELETE FROM service_orders"),
    env.DB.prepare("DELETE FROM quotes"),
    env.DB.prepare("DELETE FROM service_requests"),
    env.DB.prepare("DELETE FROM artisan_service_offerings"),
    env.DB.prepare("DELETE FROM artisan_profiles"),
    env.DB.prepare("DELETE FROM customer_profiles"),
    env.DB.prepare("DELETE FROM customer_addresses"),
    env.DB.prepare("DELETE FROM notifications"),
    env.DB.prepare("DELETE FROM user_blocks"),
    env.DB.prepare("DELETE FROM sessions"),
    env.DB.prepare("DELETE FROM verification_tokens"),
    env.DB.prepare("DELETE FROM login_attempts"),
    env.DB.prepare("DELETE FROM user_roles"),
    env.DB.prepare("DELETE FROM user_credentials"),
    env.DB.prepare("DELETE FROM users"),
    env.DB.prepare("DELETE FROM _outbox"),
    env.DB.prepare("DELETE FROM _outbox_dlq"),
    env.DB.prepare("DELETE FROM _inbox"),
    env.DB.prepare("DELETE FROM _idempotency"),
  ]);
}

async function jsonRequest(path: string, body: unknown, token?: string, idempotencyKey?: string) {
  return app.request(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: JSON.stringify(body),
  }, workerEnv);
}

async function registerAndVerify(phone: string, role: "customer" | "artisan") {
  const registration = await jsonRequest("/api/v1/accounts/register", {
    phone,
    password: "transaction-test-Password-2026",
    displayName: role === "customer" ? "Transaction Customer" : "Transaction Artisan",
    roles: [role],
  });
  expect(registration.status).toBe(201);
  const challenge = await registration.json() as { challengeId: string; debugCode: string };
  expect(challenge.debugCode).toBe("000000");

  const verification = await jsonRequest("/api/v1/accounts/verify-otp", {
    challengeId: challenge.challengeId,
    code: challenge.debugCode,
  });
  expect(verification.status).toBe(200);
  return await verification.json() as {
    accessToken: string;
    user: { id: string };
  };
}

describe("Quote decision transaction", () => {
  beforeEach(clearDatabase);

  it("allows exactly one concurrent acceptance and creates one service order", async () => {
    const customer = await registerAndVerify("0557000001", "customer");
    const artisan = await registerAndVerify("0667000002", "artisan");

    const createdRequest = await jsonRequest("/api/v1/requests", {
      categoryId: "01ARZ3NDEKTSV4RRFFQ69G5F01",
      itemId: "01ARZ3NDEKTSV4RRFFQ69G5G01",
      title: "Concurrent acceptance test",
      description: "Verify one accepted quote creates exactly one service order.",
      commune: "El Eulma",
    }, customer.accessToken);
    expect(createdRequest.status).toBe(201);
    const request = await createdRequest.json() as { id: string; status: string };
    expect(request.status).toBe("open");

    const createdQuote = await jsonRequest("/api/v1/quotes", {
      requestId: request.id,
      amount: 4500,
      description: "Concurrent acceptance test quote",
      estimatedDays: 2,
    }, artisan.accessToken, "01ARZ3NDEKTSV4RRFFQ69G5FAV");
    expect(createdQuote.status).toBe(201);
    const quote = await createdQuote.json() as { id: string; status: string };
    expect(quote.status).toBe("pending");
    const replayedQuoteResponse = await jsonRequest("/api/v1/quotes", {
      requestId: request.id,
      amount: 4500,
      description: "Concurrent acceptance test quote",
      estimatedDays: 2,
    }, artisan.accessToken, "01ARZ3NDEKTSV4RRFFQ69G5FAV");
    expect(replayedQuoteResponse.status).toBe(201);
    expect(await replayedQuoteResponse.json()).toEqual(quote);
    const mismatchedReplay = await jsonRequest("/api/v1/quotes", {
      requestId: request.id,
      amount: 4600,
      description: "Different payload with the same key",
      estimatedDays: 2,
    }, artisan.accessToken, "01ARZ3NDEKTSV4RRFFQ69G5FAV");
    expect(mismatchedReplay.status).toBe(409);
    const missingKey = await jsonRequest("/api/v1/quotes", {
      requestId: request.id,
      amount: 4700,
      description: "Missing idempotency key",
      estimatedDays: 2,
    }, artisan.accessToken);
    expect(missingKey.status).toBe(409);

    const decide = () => app.request(`/api/v1/quotes/${quote.id}/decision`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${customer.accessToken}`,
        "Idempotency-Key": "01ARZ3NDEKTSV4RRFFQ69G5FAW",
      },
      body: JSON.stringify({ decision: "accepted" }),
    }, workerEnv);
    const results = await Promise.all([decide(), decide()]);
    expect(results.map(response => response.status).sort()).toEqual([204, 204]);

    const persistedQuote = await env.DB.prepare("SELECT status FROM quotes WHERE id=?")
      .bind(quote.id).first<{ status: string }>();
    expect(persistedQuote?.status).toBe("accepted");

    const persistedRequest = await env.DB.prepare("SELECT status FROM service_requests WHERE id=?")
      .bind(request.id).first<{ status: string }>();
    expect(persistedRequest?.status).toBe("accepted");

    const serviceOrders = await env.DB.prepare("SELECT COUNT(*) AS total FROM service_orders WHERE quote_id=?")
      .bind(quote.id).first<{ total: number }>();
    expect(serviceOrders?.total).toBe(1);

    const serviceOrder = await env.DB.prepare("SELECT id FROM service_orders WHERE quote_id=?")
      .bind(quote.id).first<{ id: string }>();
    expect(serviceOrder?.id).toBeTruthy();

    const quoteEvent = await env.DB.prepare(
      "SELECT COUNT(*) AS total FROM _outbox WHERE aggregate_id=? AND event_type='Quotes.Decided'",
    ).bind(quote.id).first<{ total: number }>();
    expect(quoteEvent?.total).toBe(1);

    const serviceEvent = await env.DB.prepare(
      "SELECT COUNT(*) AS total FROM _outbox WHERE aggregate_id=? AND event_type='Services.Created'",
    ).bind(serviceOrder!.id).first<{ total: number }>();
    expect(serviceEvent?.total).toBe(1);

    const serviceId = serviceOrder!.id;
    const startService = () => app.request(`/api/v1/services/${serviceId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${artisan.accessToken}`,
        "Idempotency-Key": "01ARZ3NDEKTSV4RRFFQ69G5FC0",
      },
      body: JSON.stringify({ status: "in_progress" }),
    }, workerEnv);
    const started = await startService();
    expect(started.status).toBe(204);
    const startedReplay = await startService();
    expect(startedReplay.status).toBe(204);

    const persistedStarted = await env.DB.prepare("SELECT status FROM service_orders WHERE id=?")
      .bind(serviceId).first<{ status: string }>();
    expect(persistedStarted?.status).toBe("in_progress");
    const startedEvents = await env.DB.prepare(
      "SELECT COUNT(*) AS total FROM _outbox WHERE aggregate_id=? AND event_type='Services.StatusChanged'",
    ).bind(serviceId).first<{ total: number }>();
    expect(startedEvents?.total).toBe(1);

    const completeService = () => app.request(`/api/v1/services/${serviceId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${customer.accessToken}`,
        "Idempotency-Key": "01ARZ3NDEKTSV4RRFFQ69G5FC1",
      },
      body: JSON.stringify({ status: "completed" }),
    }, workerEnv);
    const completed = await completeService();
    expect(completed.status).toBe(204);
    const completedReplay = await completeService();
    expect(completedReplay.status).toBe(204);

    const persistedCompleted = await env.DB.prepare("SELECT status FROM service_orders WHERE id=?")
      .bind(serviceId).first<{ status: string }>();
    expect(persistedCompleted?.status).toBe("completed");
    const completedEvents = await env.DB.prepare(
      "SELECT COUNT(*) AS total FROM _outbox WHERE aggregate_id=? AND event_type='Services.StatusChanged'",
    ).bind(serviceId).first<{ total: number }>();
    expect(completedEvents?.total).toBe(2);
  }, 30_000);

  it("does not persist an idempotency replay when the preceding mutation changed no rows", async () => {
    const key = "01ARZ3NDEKTSV4RRFFQ69G5FB0";
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET status='active' WHERE id=?").bind("missing-user"),
      idempotencyInsertIfChanged(env.DB, {
        key,
        userId: "missing-user",
        module: "quotes.decide:missing-quote",
        payload: { decision: "accepted" },
        response: null,
        statusCode: 204,
      }),
    ]);

    const replay = await env.DB.prepare("SELECT key FROM _idempotency WHERE key=?")
      .bind("missing-user:" + key).first<{ key: string }>();
    expect(replay).toBeNull();
  });
});
