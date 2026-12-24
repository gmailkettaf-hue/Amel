# AMAL API Conventions

- Base path: /api/v1.
- Pagination is cursor-based; response shape: items and next_cursor.
- Sensitive mutations in Quotes and Services require Idempotency-Key (ULID), retained for 24 hours.
- Error responses use the constitution RFC 7807-style envelope.
- Validate all input with shared Zod schemas.

## Sensitive mutation idempotency
- `POST /api/v1/quotes`, `PATCH /api/v1/quotes/:id/decision`, and `PATCH /api/v1/services/:id/status` require `Idempotency-Key` containing a canonical ULID.
- Keys are scoped by authenticated user; reuse for a different module, resource, or payload is rejected.
- Successful responses are stored atomically with the mutation and Outbox events, and replayed for 24 hours.
