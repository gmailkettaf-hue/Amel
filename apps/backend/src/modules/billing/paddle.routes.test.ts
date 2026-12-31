import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "cloudflare:workers";
import { ulid } from "ulid";
import { app } from "../../index";
import type { Env } from "../../types";
import { signAccessToken } from "../accounts";

const workerEnv: Env = {
  DB: env.DB,
  APP_ENV: "test",
  JWT_SECRET: "workers-vitest-test-secret-32-characters-minimum",
  AUTH_PEPPER: "workers-vitest-test-pepper-32-characters-minimum",
  PADDLE_API_BASE_URL: "https://api.paddle.com",
  PADDLE_PROFESSIONAL_PRICE_ID: "pri_01manwv7g62mzgxgsq1rrz0cbs",
  PADDLE_PREMIUM_PRICE_ID: "pri_01manwv83dv8fskam012zym5s1",
};
const webhookSecret = "paddle-test-webhook-secret-with-sufficient-length";
const professionalPriceId = "pri_01manwv7g62mzgxgsq1rrz0cbs";
const premiumPriceId = "pri_01manwv83dv8fskam012zym5s1";
let artisanId = "";
let artisanToken = "";

async function signedHeader(rawBody: string): Promise<string> {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(webhookSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = new Uint8Array(await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(timestamp + ":" + rawBody),
  ));
  const signature = Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
  return `ts=${timestamp};h1=${signature}`;
}

async function sendWebhook(
  body: unknown,
  envOverride: Env = { ...workerEnv, PADDLE_WEBHOOK_SECRET: webhookSecret },
) {
  const rawBody = typeof body === "string" ? body : JSON.stringify(body);
  const signature = await signedHeader(rawBody);
  return app.request("/api/v1/webhooks/paddle", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Paddle-Signature": signature },
    body: rawBody,
  }, envOverride);
}

function subscriptionEvent(input: {
  eventId?: string;
  eventType?: string;
  occurredAt?: string;
  userId?: string;
  subscriptionId?: string;
  priceId?: string;
  status?: string;
} = {}) {
  return {
    event_id: input.eventId ?? ulid(),
    event_type: input.eventType ?? "subscription.created",
    occurred_at: input.occurredAt ?? "2026-12-25T10:00:00Z",
    data: {
      id: input.subscriptionId ?? "sub_" + ulid(),
      status: input.status ?? "active",
      customer_id: "ctm_test_customer",
      custom_data: { user_id: input.userId ?? artisanId },
      items: [{
        price: {
          id: input.priceId ?? professionalPriceId,
          unit_price: { amount: input.priceId === premiumPriceId ? "2000" : "1000", currency_code: "USD" },
          billing_cycle: { interval: "month", frequency: 1 },
        },
      }],
      current_billing_period: { starts_at: "2026-12-25T10:00:00Z", ends_at: "2027-01-25T10:00:00Z" },
      scheduled_change: null,
    },
  };
}

describe("Paddle billing routes", () => {
  beforeEach(async () => {
    artisanId = ulid();
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM paddle_checkout_requests"),
      env.DB.prepare("DELETE FROM paddle_webhook_quarantine"),
      env.DB.prepare("DELETE FROM artisan_subscriptions WHERE artisan_id = ?").bind(artisanId),
      env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(artisanId),
      env.DB.prepare("DELETE FROM user_roles WHERE user_id = ?").bind(artisanId),
      env.DB.prepare("DELETE FROM users WHERE id = ?").bind(artisanId),
      env.DB.prepare("INSERT INTO users(id,phone,display_name,status,created_at,updated_at) VALUES(?,?,?,'active',?,?)")
        .bind(artisanId, "+21355" + artisanId.slice(-8), "Paddle Artisan", now, now),
      env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'artisan',?)").bind(artisanId, now),
    ]);
    const sessionId = ulid();
    await env.DB.prepare(`INSERT INTO sessions
      (id,user_id,refresh_token_hash,expires_at,created_at,last_used_at,ip,user_agent)
      VALUES(?,?,?,?,?,?,?,?)`)
      .bind(sessionId, artisanId, `test-refresh-${sessionId}`, now + 15 * 60_000, now, now, "127.0.0.1", "vitest")
      .run();
    artisanToken = (await signAccessToken(artisanId, ["artisan"], workerEnv.JWT_SECRET, now, sessionId)).token;
  });

  afterEach(() => vi.unstubAllGlobals());

  it("fails closed when the webhook secret is missing or the signature is invalid", async () => {
    const missingSecret = await sendWebhook(subscriptionEvent(), workerEnv);
    expect(missingSecret.status).toBe(503);

    const rawBody = JSON.stringify(subscriptionEvent());
    const invalid = await app.request("/api/v1/webhooks/paddle", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Paddle-Signature": "ts=1;h1=invalid" },
      body: rawBody,
    }, { ...workerEnv, PADDLE_WEBHOOK_SECRET: webhookSecret });
    expect(invalid.status).toBe(401);
  });

  it("rejects malformed and incomplete signed webhook events", async () => {
    expect((await sendWebhook("{")).status).toBe(400);
    expect((await sendWebhook({ event_type: "subscription.created", data: { id: "sub_missing" } })).status).toBe(400);
  });

  it("acknowledges unrelated events without writing subscription state", async () => {
    const response = await sendWebhook(subscriptionEvent({ eventType: "transaction.completed" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ received: true, ignored: true });
  });

  it("rejects unknown plans and subscription owners without an active artisan role", async () => {
    const unknownPrice = await sendWebhook(subscriptionEvent({ priceId: "pri_not_amal" }));
    expect(unknownPrice.status).toBe(200);
    expect(await unknownPrice.json()).toEqual({ received: true, quarantined: true });

    const unknownOwner = await sendWebhook(subscriptionEvent({ userId: ulid() }));
    expect(unknownOwner.status).toBe(200);
    expect(await unknownOwner.json()).toEqual({ received: true, quarantined: true });
    const quarantined = await env.DB.prepare("SELECT COUNT(*) AS count FROM paddle_webhook_quarantine")
      .first<{ count: number }>();
    expect(quarantined?.count).toBe(2);
  });

  it("persists valid subscriptions idempotently and ignores older state", async () => {
    const subscriptionId = "sub_" + ulid();
    const eventId = ulid();
    const created = await sendWebhook(subscriptionEvent({ eventId, subscriptionId }));
    expect(created.status).toBe(200);
    expect(await created.json()).toEqual({ received: true, duplicate: false });

    const duplicate = await sendWebhook(subscriptionEvent({ eventId, subscriptionId }));
    expect(await duplicate.json()).toEqual({ received: true, duplicate: true });

    const older = await sendWebhook(subscriptionEvent({
      subscriptionId,
      eventType: "subscription.updated",
      occurredAt: "2026-12-24T10:00:00Z",
      status: "past_due",
    }));
    expect(await older.json()).toEqual({ received: true, duplicate: false });

    const row = await env.DB.prepare(
      "SELECT plan,status,unit_amount,currency_code FROM artisan_subscriptions WHERE paddle_subscription_id = ?",
    ).bind(subscriptionId).first<{ plan: string; status: string; unit_amount: string; currency_code: string }>();
    expect(row).toEqual({ plan: "professional", status: "active", unit_amount: "1000", currency_code: "USD" });
  });

  it("maps subscription lifecycle events and the premium price", async () => {
    const cases = [
      ["subscription.activated", "incomplete", "active"],
      ["subscription.resumed", "paused", "active"],
      ["subscription.paused", "active", "paused"],
      ["subscription.past_due", "active", "past_due"],
      ["subscription.trialing", "active", "trialing"],
      ["subscription.canceled", "active", "canceled"],
    ];
    for (const [eventType, status, expected] of cases) {
      const subscriptionId = "sub_" + ulid();
      const response = await sendWebhook(subscriptionEvent({
        eventType,
        status,
        priceId: premiumPriceId,
        subscriptionId,
      }));
      expect(response.status).toBe(200);
      const row = await env.DB.prepare(
        "SELECT status FROM artisan_subscriptions WHERE paddle_subscription_id = ?",
      ).bind(subscriptionId).first<{ status: string }>();
      expect(row?.status).toBe(expected);
    }
    const premium = await env.DB.prepare(
      "SELECT plan,unit_amount FROM artisan_subscriptions WHERE artisan_id = ? AND paddle_price_id = ? ORDER BY created_at DESC LIMIT 1",
    ).bind(artisanId, premiumPriceId).first<{ plan: string; unit_amount: string }>();
    expect(premium).toEqual({ plan: "premium", unit_amount: "2000" });
  });

  it("requires an authenticated artisan and never creates a checkout without server credentials", async () => {
    const unauthenticated = await app.request("/api/v1/billing/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan: "professional" }),
    }, workerEnv);
    expect(unauthenticated.status).toBe(401);

    const unavailable = await app.request("/api/v1/billing/checkout", {
      method: "POST",
      headers: { Authorization: "Bearer " + artisanToken, "Content-Type": "application/json" },
      body: JSON.stringify({ plan: "professional" }),
    }, workerEnv);
    expect(unavailable.status).toBe(503);
  });

  it("returns the provider checkout URL and sends only the server-selected price", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: { id: "txn_test_123", checkout: { url: "https://pay.paddle.com/checkout/test" } },
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await app.request("/api/v1/billing/checkout", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + artisanToken,
        "Content-Type": "application/json",
        "Idempotency-Key": "checkout-test-key-000000000001",
      },
      body: JSON.stringify({ plan: "premium" }),
    }, { ...workerEnv, PADDLE_API_KEY: "pdl_live_test_key" });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      transactionId: "txn_test_123",
      checkoutUrl: "https://pay.paddle.com/checkout/test",
      plan: "premium",
    });
    const request = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const payload = JSON.parse(String(request.body)) as {
      items: Array<{ price_id: string; quantity: number }>;
      custom_data: { user_id: string; purpose: string };
    };
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("https://api.paddle.com/transactions");
    expect(payload.items).toEqual([{ price_id: premiumPriceId, quantity: 1 }]);
    expect(payload.custom_data).toMatchObject({ user_id: artisanId, purpose: "artisan_subscription" });
  });

  it("rejects checkout URLs outside the secure Paddle-owned host set", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: { id: "txn_unsafe_url", checkout: { url: "https://evil.example/checkout" } },
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await app.request("/api/v1/billing/checkout", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + artisanToken,
        "Content-Type": "application/json",
        "Idempotency-Key": "checkout-unsafe-url-test-0001",
      },
      body: JSON.stringify({ plan: "professional" }),
    }, { ...workerEnv, PADDLE_API_KEY: "pdl_live_test_key" });

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "Paddle returned an invalid response" });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("fails closed when staging is configured with the Live Paddle endpoint", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await app.request("/api/v1/billing/checkout", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + artisanToken,
        "Content-Type": "application/json",
        "Idempotency-Key": "staging-live-endpoint-block-001",
      },
      body: JSON.stringify({ plan: "professional" }),
    }, {
      ...workerEnv,
      APP_ENV: "staging",
      PADDLE_API_KEY: "test-placeholder",
      PADDLE_API_BASE_URL: "https://api.paddle.com",
    });
    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requires an idempotency key and replays the same checkout without creating another transaction", async () => {
    const missingKey = await app.request("/api/v1/billing/checkout", {
      method: "POST",
      headers: { Authorization: "Bearer " + artisanToken, "Content-Type": "application/json" },
      body: JSON.stringify({ plan: "professional" }),
    }, { ...workerEnv, PADDLE_API_KEY: "pdl_live_test_key" });
    expect(missingKey.status).toBe(400);

    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: { id: "txn_idempotent_123", checkout: { url: "https://pay.paddle.com/checkout/idempotent" } },
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    const headers = {
      Authorization: "Bearer " + artisanToken,
      "Content-Type": "application/json",
      "Idempotency-Key": "checkout-replay-test-key-00001",
    };
    const first = await app.request("/api/v1/billing/checkout", {
      method: "POST", headers, body: JSON.stringify({ plan: "professional" }),
    }, { ...workerEnv, PADDLE_API_KEY: "pdl_live_test_key" });
    const replay = await app.request("/api/v1/billing/checkout", {
      method: "POST", headers, body: JSON.stringify({ plan: "professional" }),
    }, { ...workerEnv, PADDLE_API_KEY: "pdl_live_test_key" });
    expect(first.status).toBe(201);
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual(await first.clone().json());
    expect(fetchMock).toHaveBeenCalledOnce();

    const changedPlan = await app.request("/api/v1/billing/checkout", {
      method: "POST", headers, body: JSON.stringify({ plan: "premium" }),
    }, { ...workerEnv, PADDLE_API_KEY: "pdl_live_test_key" });
    expect(changedPlan.status).toBe(409);
  });

  it("blocks a second checkout while the artisan has a current subscription", async () => {
    const now = Date.now();
    await env.DB.prepare(
      "INSERT INTO artisan_subscriptions(paddle_subscription_id,artisan_id,paddle_price_id,plan,status,currency_code,unit_amount,billing_interval,billing_frequency,last_event_occurred_at,created_at,updated_at) VALUES(?,?,?,'professional','active','USD','1000','month',1,?,?,?)",
    ).bind("sub_existing_" + ulid(), artisanId, professionalPriceId, "2026-12-25T10:00:00Z", now, now).run();

    const response = await app.request("/api/v1/billing/checkout", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + artisanToken,
        "Content-Type": "application/json",
        "Idempotency-Key": "checkout-existing-subscription-0001",
      },
      body: JSON.stringify({ plan: "premium" }),
    }, { ...workerEnv, PADDLE_API_KEY: "pdl_live_test_key" });

    expect(response.status).toBe(409);
  });
});
