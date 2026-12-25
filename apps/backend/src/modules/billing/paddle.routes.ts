import type { Context } from "hono";
import { Hono } from "hono";
import { z } from "zod";
import { validateInput } from "../../http";
import { accountsAuth } from "../accounts";
import type { AppEnv } from "../../types";

const PROFESSIONAL_PRICE_ID = "pri_01manwv7g62mzgxgsq1rrz0cbs";
const PREMIUM_PRICE_ID = "pri_01manwv83dv8fskam012zym5s1";
const MAX_CLOCK_SKEW_SECONDS = 5;
const checkoutSchema = z.object({ plan: z.enum(["professional", "premium"]) }).strict();
const PRICE_BY_PLAN = { professional: PROFESSIONAL_PRICE_ID, premium: PREMIUM_PRICE_ID } as const;
const SUPPORTED_EVENTS = new Set([
  "subscription.created",
  "subscription.activated",
  "subscription.updated",
  "subscription.canceled",
  "subscription.past_due",
  "subscription.paused",
  "subscription.resumed",
  "subscription.trialing",
]);

type PaddleSubscription = {
  id?: string;
  status?: string;
  customer_id?: string;
  custom_data?: { user_id?: string; [key: string]: unknown } | null;
  items?: Array<{ price?: { id?: string; unit_price?: { amount?: string; currency_code?: string }; billing_cycle?: { interval?: string; frequency?: number } } }>;
  current_billing_period?: { starts_at?: string | null; ends_at?: string | null } | null;
  scheduled_change?: { action?: string | null; effective_at?: string | null } | null;
};

type PaddleEvent = {
  event_id?: string;
  event_type?: string;
  occurred_at?: string;
  data?: PaddleSubscription;
};

function safeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function verifyPaddleSignature(rawBody: string, header: string | undefined, secret: string): Promise<boolean> {
  if (!header || !secret) return false;
  const fields = header.split(";").map(part => part.trim().split("=", 2));
  const timestamp = fields.find(([key]) => key === "ts")?.[1];
  const signatures = fields.filter(([key]) => key === "h1").map(([, value]) => value);
  if (!timestamp || !/^\d+$/.test(timestamp) || signatures.length === 0) return false;
  const ts = Number(timestamp);
  if (!Number.isSafeInteger(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > MAX_CLOCK_SKEW_SECONDS) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = new Uint8Array(await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(timestamp + ":" + rawBody),
  ));
  const expectedHex = Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
  const expected = new TextEncoder().encode(expectedHex);
  return signatures.some(signature => safeEqual(expected, new TextEncoder().encode(signature.toLowerCase())));
}

function resolvePlan(priceId: string): { plan: "professional" | "premium"; amount: string } | null {
  if (priceId === PROFESSIONAL_PRICE_ID) return { plan: "professional", amount: "1000" };
  if (priceId === PREMIUM_PRICE_ID) return { plan: "premium", amount: "2000" };
  return null;
}

function eventStatus(eventType: string, payloadStatus: string | undefined): string {
  if (eventType === "subscription.canceled") return "canceled";
  if (eventType === "subscription.past_due") return "past_due";
  if (eventType === "subscription.paused") return "paused";
  if (eventType === "subscription.resumed" || eventType === "subscription.activated") return "active";
  if (eventType === "subscription.trialing") return "trialing";
  const allowed = new Set(["active", "trialing", "past_due", "paused", "canceled"]);
  return payloadStatus && allowed.has(payloadStatus) ? payloadStatus : "incomplete";
}

async function receivePaddleWebhook(c: Context<AppEnv>) {
  const secret = c.env.PADDLE_WEBHOOK_SECRET;
  if (!secret) return c.json({ error: "Webhook endpoint is not configured" }, 503);

  const rawBody = await c.req.text();
  if (!(await verifyPaddleSignature(rawBody, c.req.header("Paddle-Signature"), secret))) {
    return c.json({ error: "Invalid webhook signature" }, 401);
  }

  let event: PaddleEvent;
  try {
    event = JSON.parse(rawBody) as PaddleEvent;
  } catch {
    return c.json({ error: "Invalid JSON payload" }, 400);
  }

  if (!event.event_id || !event.event_type || !event.occurred_at || !event.data?.id) {
    return c.json({ error: "Required Paddle event fields are missing" }, 400);
  }
  if (!SUPPORTED_EVENTS.has(event.event_type)) return c.json({ received: true, ignored: true });

  const subscription = event.data;
  const userId = subscription.custom_data?.user_id;
  const priceId = subscription.items?.find(item => item.price?.id)?.price?.id;
  if (!userId || !priceId) {
    return c.json({ error: "Subscription is missing custom_data.user_id or a price ID" }, 400);
  }

  const plan = resolvePlan(priceId);
  if (!plan) return c.json({ error: "Subscription price is not an Amal plan" }, 400);

  const artisan = await c.env.DB.prepare(
    "SELECT u.id FROM users u JOIN user_roles r ON r.user_id = u.id WHERE u.id = ? AND u.status = 'active' AND r.role = 'artisan' LIMIT 1",
  ).bind(userId).first<{ id: string }>();
  if (!artisan) return c.json({ error: "Subscription owner is not an active artisan" }, 400);

  const item = subscription.items?.find(entry => entry.price?.id === priceId);
  const now = Date.now();
  const status = eventStatus(event.event_type, subscription.status);
  const periodStart = subscription.current_billing_period?.starts_at ?? null;
  const periodEnd = subscription.current_billing_period?.ends_at ?? null;
  const scheduledAction = subscription.scheduled_change?.action ?? null;
  const scheduledEffectiveAt = subscription.scheduled_change?.effective_at ?? null;
  const amount = item?.price?.unit_price?.amount ?? plan.amount;
  const currency = item?.price?.unit_price?.currency_code ?? "USD";
  const interval = item?.price?.billing_cycle?.interval ?? "month";
  const frequency = item?.price?.billing_cycle?.frequency ?? 1;

  const result = await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT OR IGNORE INTO paddle_webhook_events(event_id,event_type,paddle_subscription_id,occurred_at,received_at) VALUES(?,?,?,?,?)",
    ).bind(event.event_id, event.event_type, subscription.id, event.occurred_at, now),
    c.env.DB.prepare(
      `INSERT INTO artisan_subscriptions(
        paddle_subscription_id,artisan_id,paddle_customer_id,paddle_price_id,plan,status,currency_code,unit_amount,
        billing_interval,billing_frequency,current_period_starts_at,current_period_ends_at,scheduled_change_action,
        scheduled_change_effective_at,last_event_occurred_at,created_at,updated_at
      )
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?
      WHERE changes() = 1
      ON CONFLICT(paddle_subscription_id) DO UPDATE SET
        artisan_id=excluded.artisan_id,
        paddle_customer_id=excluded.paddle_customer_id,
        paddle_price_id=excluded.paddle_price_id,
        plan=excluded.plan,
        status=excluded.status,
        currency_code=excluded.currency_code,
        unit_amount=excluded.unit_amount,
        billing_interval=excluded.billing_interval,
        billing_frequency=excluded.billing_frequency,
        current_period_starts_at=excluded.current_period_starts_at,
        current_period_ends_at=excluded.current_period_ends_at,
        scheduled_change_action=excluded.scheduled_change_action,
        scheduled_change_effective_at=excluded.scheduled_change_effective_at,
        last_event_occurred_at=excluded.last_event_occurred_at,
        updated_at=excluded.updated_at
      WHERE excluded.last_event_occurred_at >= artisan_subscriptions.last_event_occurred_at`,
    ).bind(
      subscription.id, userId, subscription.customer_id ?? null, priceId, plan.plan, status, currency, amount,
      interval, frequency, periodStart, periodEnd, scheduledAction, scheduledEffectiveAt, event.occurred_at, now, now,
    ),
    c.env.DB.prepare(
      "UPDATE paddle_webhook_events SET processed_at = ? WHERE event_id = ? AND processed_at IS NULL",
    ).bind(now, event.event_id),
  ]);

  const inserted = Number(result[0]?.meta?.changes ?? 0) === 1;
  return c.json({ received: true, duplicate: !inserted });
}

async function createArtisanCheckout(c: Context<AppEnv>) {
  const apiKey = c.env.PADDLE_API_KEY;
  if (!apiKey) return c.json({ error: "Paddle checkout is not configured" }, 503);

  const { plan } = c.get("validatedInput") as z.infer<typeof checkoutSchema>;
  const artisanId = c.get("auth").userId;
  const existing = await c.env.DB.prepare(
    "SELECT paddle_subscription_id FROM artisan_subscriptions WHERE artisan_id = ? AND status IN ('active','trialing','past_due','paused') LIMIT 1",
  ).bind(artisanId).first<{ paddle_subscription_id: string }>();
  if (existing) return c.json({ error: "An existing subscription must be managed before starting another checkout" }, 409);

  const response = await fetch("https://api.paddle.com/transactions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      items: [{ price_id: PRICE_BY_PLAN[plan], quantity: 1 }],
      collection_mode: "automatic",
      custom_data: { user_id: artisanId, application: "amal", purpose: "artisan_subscription", plan },
    }),
  });
  const payload = await response.json() as {
    data?: { id?: string; checkout?: { url?: string | null } };
    error?: { code?: string };
  };
  if (!response.ok) {
    return c.json({ error: "Paddle could not create the checkout transaction", provider_code: payload.error?.code ?? null }, 502);
  }
  const checkoutUrl = payload.data?.checkout?.url;
  if (!payload.data?.id || !checkoutUrl) {
    return c.json({ error: "Paddle returned an incomplete checkout transaction" }, 502);
  }
  return c.json({ transactionId: payload.data.id, checkoutUrl, plan }, 201);
}

export function registerPaddleRoutes(app: Hono<AppEnv>) {
  app.post("/api/v1/webhooks/paddle", receivePaddleWebhook);
  app.post(
    "/api/v1/billing/checkout",
    accountsAuth.requireAuth(),
    accountsAuth.requireRole(["artisan"]),
    accountsAuth.requirePermission("artisans:profile:manage"),
    validateInput(checkoutSchema),
    createArtisanCheckout,
  );
}
