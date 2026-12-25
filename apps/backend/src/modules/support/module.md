# Support

## Purpose and ownership
Owns private customer/artisan support cases and their message history. This is distinct from public-content moderation, which remains Admin-owned.

## Owned tables
- support_cases
- support_case_messages
- support_case_status_history

## API
- `POST /api/v1/support/cases` creates a case with its first message.
- `GET /api/v1/support/cases` lists only the caller's cases.
- `GET /api/v1/support/cases/:id/messages` reads participant-owned history.
- `POST /api/v1/support/cases/:id/messages` adds a customer/artisan reply.
- Admins use `GET /api/v1/admin/support/cases`, `POST /api/v1/admin/support/cases/:id/messages`, and `PATCH /api/v1/admin/support/cases/:id/status`.

## Status lifecycle
`open -> pending_support -> pending_customer -> resolved -> closed`.
A customer/artisan reply moves an eligible case to `pending_support`; an admin reply moves it to `pending_customer`. Admins own status transitions. Closed cases reject new messages.

## Boundaries
- All case and history reads are owner-scoped; Admin access is guarded server-side.
- Image attachments are intentionally not included until a media-storage lifecycle is approved. Do not claim image complaints are supported.
- This module does not implement email delivery or external support-provider integration.
