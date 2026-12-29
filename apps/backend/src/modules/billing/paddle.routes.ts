import type { Context } from "hono";
import { Hono } from "hono";
import { z } from "zod";
import { ulid } from "ulid";
import { validateInput } from "../../http";
import { accountsAuth, getAccountById } from "../accounts";
import { persistPaddleSubscription } from "./repositories/paddle.repository";
import { hashOpaqueToken } from "../accounts/services/crypto";
import type { AppEnv } from "../../types";

const MAX_CLOCK_SKEW_SECONDS = 5;
const CHECKOUT_RATE_WINDOW_MS = 15 * 60_000;
const CHECKOUT_ARTISAN_LIMIT = 3;
const CHECKOUT_IP_LIMIT = 10;
const CHECKOUT_COOLDOWN_MS = 15 * 60_000;
const CHECKOUT_IDEMPOTENCY_RETENTION_MS = 30 * 24 * 60 * 60_000;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{16,128}$/;
const checkoutSchema = z.object({ plan: z.enum(["professional", "premium"]) }).strict();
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

function resolvePlan(priceId: string, env: AppEnv["Bindings"]): "professional" | "premium" | null {
  if (env.PADDLE_PROFESSIONAL_PRICE_ID && priceId === env.PADDLE_PROFESSIONAL_PRICE_ID) return "professional";
  if (env.PADDLE_PREMIUM_PRICE_ID && priceId === env.PADDLE_PREMIUM_PRICE_ID) return "premium";
  return null;
}

async function quarantinePaddleEvent(
  c: Context<AppEnv>,
  eventId: string,
  eventType: string,
  reason: string,
  rawBody: string,
) {
  await c.env.DB.prepare(`
    INSERT OR IGNORE INTO paddle_webhook_quarantine(event_id,event_type,reason,payload_hash,received_at)
    VALUES(?,?,?,?,?)
  `).bind(eventId,eventType,reason,await hashOpaqueToken(rawBody),Date.now()).run();
  return c.json({ received: true, quarantined: true }, 200);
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
  if (!c.env.PADDLE_PROFESSIONAL_PRICE_ID?.trim() || !c.env.PADDLE_PREMIUM_PRICE_ID?.trim()) {
    return c.json({ error: "Paddle price IDs are not configured for this environment" }, 503);
  }

  const subscription = event.data;
  const userId = subscription.custom_data?.user_id;
  const item = subscription.items?.find(entry => entry.price?.id);
  const priceId = item?.price?.id;
  if (!userId || !priceId) {
    return quarantinePaddleEvent(c,event.event_id,event.event_type,"missing_subscription_owner_or_price",rawBody);
  }

  const plan = resolvePlan(priceId, c.env);
  if (!plan) {
    return quarantinePaddleEvent(c,event.event_id,event.event_type,"unknown_or_wrong_environment_price",rawBody);
  }
  const unitAmount = item?.price?.unit_price?.amount;
  const currencyCode = item?.price?.unit_price?.currency_code;
  if (!unitAmount || !/^\\d+$/.test(unitAmount) || !currencyCode || !/^[A-Z]{3}$/.test(currencyCode)) {
    return quarantinePaddleEvent(c,event.event_id,event.event_type,"invalid_price_amount_or_currency",rawBody);
  }

  const artisan = await getAccountById(c.env.DB, userId);
  if (!artisan || artisan.user.status !== "active" || !artisan.roles.includes("artisan")) {
    return quarantinePaddleEvent(c,event.event_id,event.event_type,"subscription_owner_not_active_artisan",rawBody);
  }

  const inserted = await persistPaddleSubscription(c.env.DB, {
    eventId: event.event_id,
    eventType: event.event_type,
    subscriptionId: subscription.id!,
    occurredAt: event.occurred_at,
    receivedAt: Date.now(),
    artisanId: userId,
    paddleCustomerId: subscription.customer_id ?? null,
    priceId,
    plan,
    status: eventStatus(event.event_type, subscription.status),
    currencyCode,
    unitAmount,
    billingInterval: item?.price?.billing_cycle?.interval ?? "month",
    billingFrequency: item?.price?.billing_cycle?.frequency ?? 1,
    currentPeriodStartsAt: subscription.current_billing_period?.starts_at ?? null,
    currentPeriodEndsAt: subscription.current_billing_period?.ends_at ?? null,
    scheduledChangeAction: subscription.scheduled_change?.action ?? null,
    scheduledChangeEffectiveAt: subscription.scheduled_change?.effective_at ?? null,
  });

  return c.json({ received: true, duplicate: !inserted });
}

async function createArtisanCheckout(c: Context<AppEnv>) {
  const apiKey = c.env.PADDLE_API_KEY;
  const apiBaseUrl = c.env.PADDLE_API_BASE_URL?.trim();
  const professionalPriceId = c.env.PADDLE_PROFESSIONAL_PRICE_ID?.trim();
  const premiumPriceId = c.env.PADDLE_PREMIUM_PRICE_ID?.trim();
  if (!apiKey || !apiBaseUrl || !professionalPriceId || !premiumPriceId) {
    return c.json({ error: "Paddle checkout is not configured for this environment" }, 503);
  }

  let apiBase: URL;
  try {
    apiBase = new URL(apiBaseUrl);
  } catch {
    return c.json({ error: "Paddle API base URL is invalid" }, 503);
  }
  const expectedHost = c.env.APP_ENV === "staging"
    ? "sandbox-api.paddle.com"
    : c.env.APP_ENV === "production"
      ? "api.paddle.com"
      : null;
  if (apiBase.protocol !== "https:" ||
      !["api.paddle.com", "sandbox-api.paddle.com"].includes(apiBase.hostname) ||
      (expectedHost !== null && apiBase.hostname !== expectedHost) ||
      apiBase.username !== "" || apiBase.password !== "" ||
      apiBase.search !== "" || apiBase.hash !== "" ||
      (apiBase.pathname !== "/" && apiBase.pathname !== "")) {
    return c.json({ error: "Paddle API base URL is not approved for this environment" }, 503);
  }

  const idempotencyKey = c.req.header("Idempotency-Key")?.trim() ?? "";
  if (!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
    return c.json({ error: "A valid Idempotency-Key header is required" }, 400);
  }

  const { plan } = c.get("validatedInput") as z.infer<typeof checkoutSchema>;
  const artisanId = c.get("auth").userId;
  const priceId = plan === "professional" ? professionalPriceId : premiumPriceId;
  const now = Date.now();
  const idempotencyKeyHash = await hashOpaqueToken(idempotencyKey);
  const requestFingerprint = await hashOpaqueToken(`${artisanId}:${plan}:${priceId}`);
  const requestIpHash = await hashOpaqueToken(c.req.header("CF-Connecting-IP")?.trim() || "unknown");

  type CheckoutRequest = {
    request_fingerprint: string;
    status: "pending" | "created" | "failed";
    transaction_id: string | null;
    checkout_url: string | null;
  };
  const findExisting = () => c.env.DB.prepare(`
    SELECT request_fingerprint,status,transaction_id,checkout_url
    FROM paddle_checkout_requests
    WHERE artisan_id=? AND idempotency_key_hash=?
    LIMIT 1
  `).bind(artisanId,idempotencyKeyHash).first<CheckoutRequest>();

  const existing = await findExisting();
  if (existing) {
    if (existing.request_fingerprint !== requestFingerprint) {
      return c.json({ error: "Idempotency-Key was already used for a different checkout request" }, 409);
    }
    if (existing.status === "created" && existing.transaction_id && existing.checkout_url) {
      return c.json({ transactionId: existing.transaction_id, checkoutUrl: existing.checkout_url, plan }, 200);
    }
    return c.json({ error: "This checkout request is already being processed or requires reconciliation; reuse the same key later" }, 409);
  }

  const activeSubscription = await c.env.DB.prepare(
    "SELECT paddle_subscription_id FROM artisan_subscriptions WHERE artisan_id = ? AND status IN ('active','trialing','past_due','paused') LIMIT 1",
  ).bind(artisanId).first<{ paddle_subscription_id: string }>();
  if (activeSubscription) {
    return c.json({ error: "An existing subscription must be managed before starting another checkout" }, 409);
  }

  const recentCheckout = await c.env.DB.prepare(`
    SELECT id FROM paddle_checkout_requests
    WHERE artisan_id=? AND (
      status='pending' OR (status='created' AND created_at>?)
    )
    LIMIT 1
  `).bind(artisanId,now-CHECKOUT_COOLDOWN_MS).first<{id:string}>();
  if (recentCheckout) {
    return c.json({ error: "A recent checkout is already open or awaiting reconciliation" }, 409);
  }

  await c.env.DB.prepare("DELETE FROM paddle_checkout_requests WHERE expires_at<=? AND status IN ('created','failed')").bind(now).run();
  const reservation = await c.env.DB.prepare(`
    INSERT INTO paddle_checkout_requests
      (id,artisan_id,idempotency_key_hash,request_fingerprint,request_ip_hash,plan,status,created_at,updated_at,expires_at)
    SELECT ?,?,?,?,?,?,'pending',?,?,?
    WHERE
      (SELECT COUNT(*) FROM paddle_checkout_requests WHERE artisan_id=? AND created_at>?) < ?
      AND
      (SELECT COUNT(*) FROM paddle_checkout_requests WHERE request_ip_hash=? AND created_at>?) < ?
      AND NOT EXISTS (
        SELECT 1 FROM paddle_checkout_requests
        WHERE artisan_id=? AND status='pending'
      )
      AND NOT EXISTS (
        SELECT 1 FROM paddle_checkout_requests
        WHERE artisan_id=? AND status='created' AND created_at>?
      )
    ON CONFLICT(artisan_id,idempotency_key_hash) DO NOTHING
  `).bind(
    ulid(),artisanId,idempotencyKeyHash,requestFingerprint,requestIpHash,plan,
    now,now,now+CHECKOUT_IDEMPOTENCY_RETENTION_MS,
    artisanId,now-CHECKOUT_RATE_WINDOW_MS,CHECKOUT_ARTISAN_LIMIT,
    requestIpHash,now-CHECKOUT_RATE_WINDOW_MS,CHECKOUT_IP_LIMIT,
    artisanId,artisanId,now-CHECKOUT_COOLDOWN_MS,
  ).run();

  if ((reservation.meta?.changes ?? 0) !== 1) {
    const raced = await findExisting();
    if (raced) {
      if (raced.request_fingerprint !== requestFingerprint) {
        return c.json({ error: "Idempotency-Key was already used for a different checkout request" }, 409);
      }
      if (raced.status === "created" && raced.transaction_id && raced.checkout_url) {
        return c.json({ transactionId: raced.transaction_id, checkoutUrl: raced.checkout_url, plan }, 200);
      }
      return c.json({ error: "This checkout request is already being processed" }, 409);
    }
    const recentAfterRace = await c.env.DB.prepare(`
      SELECT id FROM paddle_checkout_requests
      WHERE artisan_id=? AND (
        status='pending' OR (status='created' AND created_at>?)
      )
      LIMIT 1
    `).bind(artisanId,now-CHECKOUT_COOLDOWN_MS).first<{id:string}>();
    if (recentAfterRace) {
      return c.json({ error: "A recent checkout is already open or awaiting reconciliation" }, 409);
    }
    return c.json({ error: "Checkout rate limit exceeded; try again later" }, 429);
  }

  let response: Response;
  try {
    response = await fetch(new URL("/transactions", apiBase).toString(), {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [{ price_id: priceId, quantity: 1 }],
        collection_mode: "automatic",
        custom_data: { user_id: artisanId, application: "amal", purpose: "artisan_subscription", plan },
      }),
    });
  } catch {
    // Keep the reservation pending: the provider may have created the transaction
    // even if the network failed before its response reached this Worker.
    return c.json({ error: "Paddle checkout outcome is unknown; do not retry with a new key" }, 502);
  }

  let payload: {
    data?: { id?: string; checkout?: { url?: string | null } };
    error?: { code?: string };
  };
  try {
    payload = await response.json() as typeof payload;
  } catch {
    await c.env.DB.prepare(
      "UPDATE paddle_checkout_requests SET status='failed',updated_at=? WHERE artisan_id=? AND idempotency_key_hash=? AND status='pending'",
    ).bind(Date.now(),artisanId,idempotencyKeyHash).run();
    return c.json({ error: "Paddle returned an invalid response" }, 502);
  }

  if (!response.ok) {
    await c.env.DB.prepare(
      "UPDATE paddle_checkout_requests SET status='failed',provider_error_code=?,updated_at=? WHERE artisan_id=? AND idempotency_key_hash=? AND status='pending'",
    ).bind(payload.error?.code ?? null,Date.now(),artisanId,idempotencyKeyHash).run();
    return c.json({ error: "Paddle could not create the checkout transaction", provider_code: payload.error?.code ?? null }, 502);
  }

  const checkoutUrl = payload.data?.checkout?.url;
  const transactionId = payload.data?.id;
  if (!transactionId || !checkoutUrl) {
    await c.env.DB.prepare(
      "UPDATE paddle_checkout_requests SET status='failed',updated_at=? WHERE artisan_id=? AND idempotency_key_hash=? AND status='pending'",
    ).bind(Date.now(),artisanId,idempotencyKeyHash).run();
    return c.json({ error: "Paddle returned an incomplete checkout transaction" }, 502);
  }

  const stored = await c.env.DB.prepare(`
    UPDATE paddle_checkout_requests
    SET status='created',transaction_id=?,checkout_url=?,updated_at=?
    WHERE artisan_id=? AND idempotency_key_hash=? AND status='pending'
  `).bind(transactionId,checkoutUrl,Date.now(),artisanId,idempotencyKeyHash).run();
  if ((stored.meta?.changes ?? 0) !== 1) {
    return c.json({ error: "Paddle created a transaction but local checkout state could not be confirmed" }, 503);
  }
  return c.json({ transactionId, checkoutUrl, plan }, 201);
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
