# ADR-014: Artisan Platform Subscription Billing with Paddle

- **Status:** Accepted product decision; implementation hardening in progress
- **Decision date:** 2026-12-29
- **Scope:** Recurring platform subscriptions purchased by artisans

## Context

Amal has approved two monthly artisan platform plans:

- Professional: USD 10 per month.
- Premium: USD 20 per month.

The existing Paddle integration creates transactions for these platform subscriptions. The constitution's previous blanket prohibition on payment collection did not distinguish platform subscription revenue from customer-to-artisan service payments, creating a governance contradiction.

## Decision

1. Paddle may be used only to collect recurring subscription fees owed by artisans to Amal for platform features.
2. Paddle must not be used to collect, hold, route, split, or guarantee money paid by customers to artisans for services.
3. Amal does not charge a commission or percentage of a service's value. Artisan subscription fees are independent platform fees.
4. Production uses Paddle Live; staging uses Paddle Sandbox. Price IDs and API base URLs are environment-specific. A missing price ID, API base URL, API key, or webhook secret fails closed.
5. Paddle API keys and webhook secrets are Cloudflare Worker secrets. Price IDs and the approved API base URL are non-secret environment configuration.
6. Checkout creation requires a client-generated `Idempotency-Key`. Amal stores a durable, user-scoped idempotency record in D1, replays completed requests with the same key and payload, rejects key reuse with a different payload, serializes concurrent checkout attempts for the same artisan, and enforces per-artisan and per-IP rate limits.
7. A checkout request left in an uncertain/pending state after a network failure must not be retried with a new key until its provider outcome is reconciled. This prevents accidental creation of a second financial transaction.
8. Webhook signature verification uses the raw request body and Paddle's timestamped HMAC signature. Webhook event persistence is idempotent and protects against out-of-order delivery.
9. Signed but permanently unprocessable events (for example, an unknown environment price or an owner that is not an active artisan) are recorded in a quarantine table using a payload hash, then acknowledged to prevent endless provider retries. Temporary configuration or database failures return a retryable error.
10. Unknown amounts are never guessed from the plan name. Subscription amount and currency must come from the verified Paddle event payload.
11. No production deployment, production D1 migration, live transaction, or paid infrastructure change is authorized by this ADR alone; the existing explicit production approval gate remains in force.

## Configuration contract

| Variable | Production | Staging |
|---|---|---|
| `PADDLE_API_BASE_URL` | `https://api.paddle.com` | `https://sandbox-api.paddle.com` |
| `PADDLE_PROFESSIONAL_PRICE_ID` | Live Professional price ID | Sandbox Professional price ID |
| `PADDLE_PREMIUM_PRICE_ID` | Live Premium price ID | Sandbox Premium price ID |
| `PADDLE_API_KEY` | Cloudflare secret (Live) | Cloudflare secret (Sandbox) |
| `PADDLE_WEBHOOK_SECRET` | Live notification destination secret | Sandbox notification destination secret |

Staging must never inherit production price IDs or a Live API key. The staging price IDs must be set in the staging Worker environment before checkout is enabled.

## Acceptance evidence

- Missing configuration returns 503 without calling Paddle.
- Missing or malformed `Idempotency-Key` returns 400.
- Repeating the same key and same plan returns the original transaction without a second Paddle request.
- Reusing a key with a different plan returns 409.
- Concurrent distinct checkout requests for one artisan cannot create parallel open transactions.
- Per-artisan and per-IP rate limits are enforced by one atomic D1 reservation statement.
- A verified subscription webhook updates D1 once; duplicates and older events cannot roll back newer state.
- Unknown price/owner/amount events are quarantined and acknowledged; temporary service failures remain retryable.
- Staging is proven to call the Sandbox endpoint with Sandbox credentials and price IDs; production is proven separately only after explicit approval.

