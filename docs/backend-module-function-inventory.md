# Backend Function and Module Inventory

Status: active implementation inventory for Amel.
Scope: backend business modules under `apps/backend/src/modules`.
This document tracks source-backed module ownership and gaps. It does not certify runtime behavior.

## Module inventory

| Module | Responsibility | Public entry point | Current known gaps |
|---|---|---|---|
| Accounts | Firebase Email/Password identity/session bridge, Google social identity, roles, provider challenges/rate limits, blocks | `modules/accounts/index.ts` | Firebase token/account verification, verified-email enforcement, customer-only auto-provisioning, email reset/verification UI and Google social auth are implemented. Real Firebase and Google journeys remain unverified; Facebook configuration is incomplete. Phone is optional; no OTP/SMS. |
| Customers | Customer profile preferences and saved addresses | `modules/customers/index.ts` | Profile read/update and address list/create/update/delete are present with customer-scoped repository predicates; first address defaults automatically and deleting the default selects a replacement. Source-reviewed only; transaction/race behavior and cursor pagination remain unverified. |
| Artisans | Professional profiles and service offerings | `modules/artisans/index.ts` | Own-profile read/update and offering list/create/deactivate are present; mutations are scoped by artisan ID. Public discovery is bounded but returns offering-level rows and has no cursor contract. Source-reviewed only; runtime and edge-case verification remain pending. |
| Catalog | Service taxonomy, category/item administration, search | `modules/catalog/index.ts` | Verify cursor pagination and FTS maintenance behavior at scale. |
| Requests | Customer service requests and artisan discovery | `modules/requests/index.ts` | Create/list-own/list-open and access-controlled detail are present. Update, customer withdrawal/closure, and cursor pagination remain unimplemented; detail access is limited to the owning customer or an artisan while the request is open/quoted. |
| Quotes | Artisan quotes and customer decisions | `modules/quotes/index.ts` | Shared idempotency is now wired into submit/decision batches with 24-hour replay; focused tests and runtime verification remain pending. |
| Services | Accepted service-order lifecycle | `modules/services/index.ts` | Shared idempotency is now wired into status-change batches with 24-hour replay; focused tests and runtime verification remain pending. Verify cancellation policy and complete history/pagination. |
| Reviews | Verified reviews for completed services | `modules/reviews/index.ts` | Customer create is restricted to a completed service; own and public artisan lists are bounded to 100. Edit/delete, moderation, response policy and cursor pagination remain undefined or unimplemented. |
| Messaging | Participant-only conversations and messages | `modules/messaging/index.ts` | Per-user hide/mute/delete semantics are not exposed by the inspected routes; cursor pagination and attachment support are not claimed. |
| Notifications | Durable in-app notifications from Outbox | `modules/notifications/index.ts` | Own-notification list is bounded to 100, exact unread count is exposed separately, and mark-read is user-scoped. Cursor pagination, retention policy and runtime verification remain open. |
| Reels | Feed, drafts, engagement, reports and moderation | `modules/reels/index.ts` | Approved media provider and end-to-end upload/processing/playback remain deferred; do not enable Mux/R2 without an approved decision. |
| Advertising | Advertiser requests, Admin campaign management, approval, manual activation, Core-only inventory and event tracking | `modules/advertising/index.ts` | Media upload and asset ownership/scanning are not verified; billing, wallet, targeting and fraud controls remain deferred. Campaign changes are source-only until migration and runtime checks pass. |
| Admin | Moderation, account administration, metrics and audit | `modules/admin/index.ts` | Verify complete administrative coverage and authorization/audit tests for every sensitive action. |\n| Billing (Paddle) | Artisan Professional/Premium subscriptions and provider lifecycle webhooks | `modules/billing/index.ts` | Source routes and schema are added; checkout, webhook, migration, secrets and production behavior remain unverified and inactive. |

## Shared implementation rules

1. Each module owns its tables, repositories and domain rules.
2. Cross-module work uses the owning module's exported API, an HTTP contract, or shared domain events. Direct cross-module SQL is forbidden except for a narrowly scoped, rationale-backed entry in `scripts/table-access-exceptions.json`; the current sole exception is Messaging's read-only atomic block predicate on Accounts-owned `user_blocks`.
3. Mutations that change domain state and emit an event must commit both in one D1 batch.
4. Every endpoint validates path, query and body input; authenticated routes follow auth → role → permission → validation.
5. List endpoints must be bounded and use a documented cursor contract where the product requires pagination.
6. Sensitive Quotes and Services mutations require a valid ULID `Idempotency-Key`, scoped to the authenticated principal and operation, retained for 24 hours, with original status/body replay. Reuse for a different operation or payload is rejected. Source integration exists for quote submission, quote decisions, and service status transitions; runtime verification remains pending.
7. Do not claim a module complete from source presence alone. Completion requires implementation review, targeted tests, typecheck, lint, architecture validation and build. These checks remain paused by owner instruction until explicitly re-enabled.

## Priority implementation queue

### P0 — complete the sensitive mutation contract
- [x] Implement shared idempotency lookup/replay and atomic persistence for Quotes and Services mutations.
- [x] Reject malformed keys and key reuse across principals/operations/payloads.
- [x] Persist the idempotency record in the same D1 batch as domain writes and Outbox events, so a failed batch leaves no completed record.
- [x] Add quote submission replay coverage to the existing transaction regression test source; execution remains paused.
- [x] Source review confirms idempotency writes are appended to the same D1 batch as domain writes and Outbox events; runtime atomicity remains unverified until tests are re-enabled.

### P1 — complete business lifecycle coverage
- [x] Requests: add a read-only detail endpoint with owner/customer and open-request/artisan access checks.
- [ ] Requests: define and implement update/withdraw lifecycle only after confirming the approved product rules; add cursor pagination.
- [x] Customers and Artisans: source review confirms profile/address and profile/offerings CRUD routes plus owner-scoped mutation predicates; runtime verification remains pending.
- [ ] Reviews: define moderation/edit/delete policy before adding mutations; current source supports completed-service creation and bounded reads only.
- [ ] Messaging: define per-user hide/mute semantics before adding routes.
- [ ] Notifications: add cursor pagination only after selecting a stable cursor contract; current source supports bounded own-list and user-scoped mark-read.
- [ ] Admin: maintain explicit role/permission/audit coverage for every sensitive operation.

### P2 — integration and operational readiness
- [ ] Replace bounded/fixed-window list responses with cursor pagination where required by product/API contracts; candidates confirmed in this review: artisan discovery, reviews, messaging, notifications, requests.
- [ ] Add integration coverage for cross-module workflows: request → quote → accepted service → status lifecycle → review → notification.
- [ ] Verify all module exports and table ownership with the architecture validator.
- [ ] Run tests, typecheck, lint and build only after the owner lifts the current validation hold.

## Historical evidence checkpoint — 2026-12-24 (superseded below)

The initial checkpoint recorded the pre-integration state of Quotes and Services. It is retained as history only; the later idempotency implementation checkpoint below is authoritative for current source status.


### P0 implementation update — 2026-12-24
- Added `apps/backend/src/idempotency.ts`: ULID validation, principal-scoped keys, operation/payload matching, 24-hour expiry, replay lookup and prepared insert.
- Quotes submit, quote decision, and service status transition now require `Idempotency-Key`; idempotency rows are committed in the same D1 batch as domain writes and Outbox events.
- The quote transaction test source now supplies keys and checks replay of a repeated quote submission. Test execution is still paused, so this is not runtime-verified.


## Idempotency implementation checkpoint
- Shared helper: `apps/backend/src/idempotency.ts`.
- Integrated mutations: quote submission, quote decision, service status transition.
- Key format: canonical ULID; storage scope: authenticated user + key; fingerprint: operation/resource + validated payload; TTL: 24 hours.
- D1 batch includes business mutation, Outbox statements and idempotency result. Duplicate concurrent requests attempt the same unique key; after a batch conflict, handlers read and replay the committed result when the payload matches.
- Test source covers quote submission replay, changed-payload rejection, missing-key rejection, and concurrent quote decision replay. Runtime validation is intentionally pending.
- Known remaining work: direct service idempotency test, negative cross-operation/key tests, static analysis, and broader workflow lifecycle gaps listed above.


## Stage 8 readiness reconciliation — 2026-12-24

- The current source integrates shared idempotency into quote submission, quote decision, and service status transition. The earlier pre-integration evidence checkpoint above is historical and must not be read as current state.
- Current known gaps remain: Requests lifecycle endpoints; product-approved customer/artisan lifecycle edge cases; review edit/delete/moderation policy; messaging per-user hide/mute policy; notification cursor pagination/read-state; and Admin permission/audit coverage.
- Jobs & Recruitment is a planned target only and has no backend module implementation.
- This inventory is a source-level map, not runtime certification. Tests, typecheck, lint, architecture validation, and builds must be run on one exact commit after the validation hold is lifted.


## Source review update — 2026-12-24 (read-only route audit)

- Customers: own-profile GET/PATCH and address GET/POST/PATCH/DELETE are present. Address writes are scoped by `customer_id`; create auto-selects the first address as default; deleting the default selects the newest remaining address. This confirms source coverage, not race-safety or runtime behavior.
- Artisans: own-profile GET/PATCH and offerings GET/POST/DELETE are present. Offering mutations are scoped by both offering ID and artisan ID. Public discovery is bounded by `input.limit`, but SQL emits one row per offering rather than a distinct artisan aggregate and has no cursor. Treat result-shape/pagination as an API-contract review item.
- Reviews: creation verifies a completed service for the requesting customer; own and public artisan lists are each limited to 100. No edit/delete/moderation route was found in the inspected route file.
- Messaging: conversation creation is request/service-linked; list and message history are bounded to 100; membership is checked before reading/sending and bidirectional blocks prevent sending. Per-user hide/mute/delete and image attachments are absent from inspected routes; product contract is required before implementation.
- Notifications: own-list is limited to 100 and mark-read includes both notification ID and authenticated user ID. No cursor or unread-count endpoint is present. Retention remains a policy decision.
- Admin: moderation, audit, outbox/DLQ operations and super-admin account role/status management are present in source. This is source coverage only; per-action authorization/audit acceptance remains unverified.
- No tests, typecheck, lint, architecture validation, build, CI, migrations, database writes or deployment were run. The validation hold remains active.


### Notifications exact unread count — implemented / not runtime-verified (2026-12-24)

- Added authenticated `GET /api/v1/notifications/unread-count`; it applies the same auth, role and self-read permission guards as the notification list and counts only rows owned by the current principal with `read_at IS NULL`.
- Customer and Artisan apps now fetch the exact count independently of the latest 100 notification rows, so navigation badges do not undercount when older unread notifications fall outside the list window.
- Mark-read decrements the in-memory exact count only when the matching locally loaded notification was unread; it never decrements for an already-read or non-listed notification.
- Source-level only. Tests, typecheck, lint, architecture validation, build and CI remain paused.


## Idempotency failure-path correction — 2026-12-24

- Added `idempotencyInsertIfChanged`, which writes the replay record only when the immediately preceding D1 statement changed exactly one row.
- Service status transitions and customer quote decisions now use the conditional insert after their conditional Outbox chain. A failed/concurrently-lost state transition therefore cannot leave a successful-looking replay record.
- Quote submission retains the unconditional idempotency insert because its quote row is inserted as the first statement in the same batch.
- Added a regression test source case proving that a zero-row mutation does not persist an idempotency record. Test execution remains paused; this is source-level only.


## Service lifecycle idempotency regression coverage — 2026-12-24

- Extended the Quotes transaction integration test through the accepted service order: artisan scheduled → in_progress, then customer in_progress → completed.
- Each transition is submitted twice with the same participant-scoped key; the test source asserts replayed 204 responses, final persisted state, and one Outbox event per transition.
- This adds direct source coverage for the Services idempotency path without running the test. Runtime validation remains pending.


## Reels submission atomicity — 2026-12-24

- Closed a source-level race in submit-for-review: a ready draft previously used two independent D1 batches (`draft → processing`, then `processing → pending_review`).
- Added a repository operation that performs both conditional transitions in one D1 batch; the route uses it for drafts and preserves the existing processing retry path.
- Added service regression coverage for success and a lost/invalid transition. Runtime tests remain paused.


## Reels view-count client correction — 2026-12-24

- The Reels client now increments its displayed view count only when `POST /api/v1/reels/:id/view` returns `recorded: true`.
- A server-side duplicate inside the 24-hour per-user window no longer inflates the client count. Failed requests clear the local deduplication marker so a later playback can retry.
- Source-only change; no frontend tests/build were run.


## Messaging block/send race correction — 2026-12-24

- Replaced the separate block preflight reads with a conditional `INSERT ... SELECT ... WHERE NOT EXISTS` that checks both `user_blocks` directions as part of the message-write batch.
- Conversation activity timestamp and `Messaging.MessageSent` Outbox publication are conditional on the message insert changing one row. A blocked send returns 403 and creates neither message nor event.
- This closes the block-check/message-insert race at the persistence boundary. Tests and runtime validation remain paused.


## Notifications mark-read idempotency — 2026-12-24

- The user-scoped mark-read mutation now updates only rows with `read_at IS NULL`.
- Repeated mark-read calls preserve the original timestamp and do not perform redundant writes; non-owned IDs remain unaffected and the route keeps its 204 response.
- Runtime validation remains pending under the current validation pause.
\n\n## Paddle billing implementation checkpoint — 2026-12-25\n\n- Added `modules/billing/paddle.routes.ts` with an authenticated artisan checkout endpoint and a signature-verified Paddle webhook endpoint.\n- Added migration `0024_paddle_subscriptions.sql` for artisan subscription state and unique webhook event tracking.\n- Checkout accepts a plan key only; price IDs are selected server-side and the authenticated user ID is attached as Paddle `custom_data`.\n- Webhook signature verification uses the raw request body, timestamp tolerance and HMAC-SHA256. Duplicate event IDs are ignored and older event timestamps cannot overwrite newer subscription state.\n- This is source-only. No test, typecheck, lint, build, CI, D1 migration, secret write, Paddle notification destination or deployment was performed.\n