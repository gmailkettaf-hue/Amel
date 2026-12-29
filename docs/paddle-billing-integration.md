# Paddle Billing Module

Status: source implemented; production activation pending explicit approval.

## Scope

Paddle is used only for recurring artisan subscriptions owed to Amal. It must never collect, hold, route, split, or guarantee customer-to-artisan service payments. Amal does not charge a commission on service value.

## Plans

- Professional: USD 10/month.
- Premium: USD 20/month.

Paddle price IDs are environment-specific configuration. Never reuse a Live price ID in Staging.

## Public routes

- `POST /api/v1/billing/checkout`: authenticated active artisan only. Accepts `{ "plan": "professional" | "premium" }` and requires an `Idempotency-Key` header. The backend resolves the configured price ID and creates an automatic-collection transaction. Repeating the same key and payload replays the stored transaction; reusing the key with a different payload returns 409.
- `POST /api/v1/webhooks/paddle`: provider callback protected by Paddle HMAC signature verification over the raw body and timestamp, with a five-second clock-skew tolerance. Supported lifecycle events include created, activated, updated, canceled, past_due, paused, resumed, and trialing.

## Environment configuration

Non-secret Worker variables:

- `PADDLE_API_BASE_URL`
- `PADDLE_PROFESSIONAL_PRICE_ID`
- `PADDLE_PREMIUM_PRICE_ID`

Required Worker secrets:

- `PADDLE_API_KEY`
- `PADDLE_WEBHOOK_SECRET`

Environment rules:

| Environment | API base URL | Credentials and prices |
|---|---|---|
| Staging | `https://sandbox-api.paddle.com` | Sandbox API key, webhook secret, and Sandbox price IDs only |
| Production | `https://api.paddle.com` | Live API key, webhook secret, and Live price IDs only |

The application fails closed with 503 if required configuration is missing or invalid. Do not add secrets to Wrangler TOML or Git.

## Persistence and safety

- Migration `0024_paddle_subscriptions.sql` creates `artisan_subscriptions` and `paddle_webhook_events`.
- Migration `0047_paddle_checkout_idempotency.sql` creates durable checkout idempotency/rate-limit records and the signed-webhook quarantine table.
- Checkout reservations are stored in D1 before calling Paddle. Completed requests replay their stored transaction; concurrent requests for the same artisan are serialized; per-artisan and per-IP limits are enforced atomically.
- If the network outcome is unknown, the reservation remains pending. Do not retry with a new key until the Paddle transaction outcome is reconciled.
- Webhook persistence is idempotent. Older events cannot roll subscription state backward.
- Signed but permanently unprocessable events are quarantined with a payload hash and acknowledged; temporary configuration or database failures remain retryable.
- Subscription amount and currency must come from the verified Paddle event payload. The backend must never infer or guess an amount from the plan name.

## Activation checklist

- [ ] Configure Sandbox price IDs and Sandbox secrets in Staging.
- [ ] Confirm Staging requests use the Sandbox API endpoint and never Live credentials.
- [ ] Apply migrations to the intended Staging D1 database only after approval.
- [ ] Validate checkout idempotency, concurrent checkout blocking, rate limits, webhook duplicates, ordering and quarantine in Staging.
- [ ] Obtain explicit production approval before changing Production Worker variables/secrets or applying migrations.
- [ ] Confirm Production price IDs are Live IDs and Production uses the Live API endpoint.
- [ ] Apply approved migrations to Production and deploy the Worker through the approved release workflow.
- [ ] Create the Paddle Live notification destination at `https://amal-backend.wissal-algeria.workers.dev/api/v1/webhooks/paddle`.
- [ ] Subscribe to the supported subscription lifecycle events and store the generated endpoint secret as `PADDLE_WEBHOOK_SECRET`.
- [ ] Complete one controlled Live checkout only after explicit approval; verify the D1 subscription row and duplicate/out-of-order webhook behavior.

No production migration, secret write, Paddle destination creation, deployment, or Live transaction is authorized by this document alone.
