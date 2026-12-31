import type { Context } from "hono";
import { Hono } from "hono";
import { getAccountById, hashOpaqueToken } from "../accounts";
import { persistPaddleSubscription } from "./repositories/paddle.repository";
import type { AppEnv } from "../../types";
import { z } from "zod";

const MAX_CLOCK_SKEW_SECONDS = 5;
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

const paddleSubscriptionSchema = z.object({
  id: z.string().trim().min(1),
  status: z.string().optional(),
  customer_id: z.string().trim().min(1).optional(),
  custom_data: z.object({ user_id: z.string().trim().min(1).optional() }).passthrough().nullable().optional(),
  items: z.array(z.object({
    price: z.object({
      id: z.string().trim().min(1).optional(),
      unit_price: z.object({
        amount: z.string().regex(/^\\d+$/).optional(),
        currency_code: z.string().regex(/^[A-Z]{3}$/).optional(),
      }).optional(),
      billing_cycle: z.object({
        interval: z.string().trim().min(1).optional(),
        frequency: z.number().int().positive().optional(),
      }).optional(),
    }).optional(),
  })).optional(),
  current_billing_period: z.object({
    starts_at: z.string().datetime().nullable().optional(),
    ends_at: z.string().datetime().nullable().optional(),
  }).nullable().optional(),
  scheduled_change: z.object({
    action: z.string().trim().min(1).nullable().optional(),
    effective_at: z.string().datetime().nullable().optional(),
  }).nullable().optional(),
}).passthrough();

const paddleEventSchema = z.object({
  event_id: z.string().trim().min(1).max(256),
  event_type: z.string().trim().min(1).max(128),
  occurred_at: z.string().datetime(),
  data: paddleSubscriptionSchema,
}).passthrough();

type PaddleEvent = z.infer<typeof paddleEventSchema>;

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

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return c.json({ error: "Invalid JSON payload" }, 400);
  }
  const parsedEvent = paddleEventSchema.safeParse(payload);
  if (!parsedEvent.success) {
    return c.json({ error: "Invalid Paddle event shape" }, 400);
  }
  const event: PaddleEvent = parsedEvent.data;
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
  if (!unitAmount || !/^\d+$/.test(unitAmount) || !currencyCode || !/^[A-Z]{3}$/.test(currencyCode)) {
    return quarantinePaddleEvent(c,event.event_id,event.event_type,"invalid_price_amount_or_currency",rawBody);
  }

  const artisan = await getAccountById(c.env.DB, userId);
  if (!artisan || artisan.user.status !== "active" || !artisan.roles.includes("artisan")) {
    return quarantinePaddleEvent(c,event.event_id,event.event_type,"subscription_owner_not_active_artisan",rawBody);
  }

  const inserted = await persistPaddleSubscription(c.env.DB, {
    eventId: event.event_id,
    eventType: event.event_type,
    subscriptionId: subscription.id,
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

export function registerPaddleWebhookRoute(app: Hono<AppEnv>) {
  app.post("/api/v1/webhooks/paddle", receivePaddleWebhook);
}
