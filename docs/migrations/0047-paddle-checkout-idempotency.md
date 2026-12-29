# Migration 0047 — Paddle checkout idempotency

## Forward change

Adds two isolated billing-support tables:

- `paddle_checkout_requests`: durable checkout idempotency records, per-artisan/IP rate-limit evidence, provider transaction references, and pending/created/failed state.
- `paddle_webhook_quarantine`: event ID, type, reason, payload hash, and receive time for signed events that cannot be applied permanently.

The migration is additive. It does not alter existing subscription rows or payment history.

## Rollback

Rollback is destructive to idempotency and quarantine evidence. Do not run while any deployed Worker version references these tables. First disable the checkout/webhook code that reads or writes them and confirm there are no unresolved pending checkout requests requiring reconciliation.

After an approved rollback window, execute:

```sql
DROP INDEX IF EXISTS idx_paddle_checkout_expiry;
DROP INDEX IF EXISTS idx_paddle_checkout_ip_window;
DROP INDEX IF EXISTS idx_paddle_checkout_artisan_window;
DROP TABLE IF EXISTS paddle_checkout_requests;

DROP INDEX IF EXISTS idx_paddle_webhook_quarantine_received;
DROP TABLE IF EXISTS paddle_webhook_quarantine;
```

Do not delete or roll back `artisan_subscriptions` or `paddle_webhook_events`; they are created by earlier migrations and contain independent subscription state and webhook idempotency evidence.

## Safety

- Apply first to local/CI databases, then Staging after approval.
- Production application requires a separate explicit approval and a verified backup.
- Never use a production D1 target for test or load-test migration validation.
