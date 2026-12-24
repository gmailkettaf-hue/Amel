# Backend Function and Module Inventory

Status: active implementation inventory for Amel.
Scope: backend business modules under `apps/backend/src/modules`.
This document tracks source-backed module ownership and gaps. It does not certify runtime behavior.

## Module inventory

| Module | Responsibility | Public entry point | Current known gaps |
|---|---|---|---|
| Accounts | Identity, credentials, sessions, roles, OTP, blocks, login throttling | `modules/accounts/index.ts` | Email-only registration, password recovery, account profile editing, provider-backed OTP remain incomplete or blocked. |
| Customers | Customer profile preferences and saved addresses | `modules/customers/index.ts` | Verify full update/delete/default-address lifecycle and endpoint coverage. |
| Artisans | Professional profiles and service offerings | `modules/artisans/index.ts` | Verify complete profile/offerings lifecycle and ownership edge cases. |
| Catalog | Service taxonomy, category/item administration, search | `modules/catalog/index.ts` | Verify cursor pagination and FTS maintenance behavior at scale. |
| Requests | Customer service requests and artisan discovery | `modules/requests/index.ts` | Create/list-own/list-open and access-controlled detail are present. Update, customer withdrawal/closure, and cursor pagination remain unimplemented; detail access is limited to the owning customer or an artisan while the request is open/quoted. |
| Quotes | Artisan quotes and customer decisions | `modules/quotes/index.ts` | Shared idempotency is now wired into submit/decision batches with 24-hour replay; focused tests and runtime verification remain pending. |
| Services | Accepted service-order lifecycle | `modules/services/index.ts` | Shared idempotency is now wired into status-change batches with 24-hour replay; focused tests and runtime verification remain pending. Verify cancellation policy and complete history/pagination. |
| Reviews | Verified reviews for completed services | `modules/reviews/index.ts` | Verify edit/delete policy, response/moderation policy and cursor pagination against product requirements. |
| Messaging | Participant-only conversations and messages | `modules/messaging/index.ts` | Per-user hide/mute/delete semantics are not exposed by the inspected routes; cursor pagination and attachment support are not claimed. |
| Notifications | Durable in-app notifications from Outbox | `modules/notifications/index.ts` | Verify pagination/read-state lifecycle and retention policy. |
| Reels | Feed, drafts, engagement, reports and moderation | `modules/reels/index.ts` | Approved media provider and end-to-end upload/processing/playback remain deferred; do not enable Mux/R2 without an approved decision. |
| Advertising | Campaigns, creatives, approval, inventory and event tracking | `modules/advertising/index.ts` | Asset existence/ownership/scanning is not verified; billing, wallet, targeting and fraud controls remain deferred. |
| Admin | Moderation, account administration, metrics and audit | `modules/admin/index.ts` | Verify complete administrative coverage and authorization/audit tests for every sensitive action. |

## Shared implementation rules

1. Each module owns its tables, repositories and domain rules.
2. Cross-module work uses the owning module's exported API, an HTTP contract, or shared domain events; never query another module's tables directly.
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
- [ ] Customers and Artisans: verify full profile/address/offerings CRUD and ownership boundaries.
- [ ] Reviews: define moderation/edit/delete policy and implement only approved behavior.
- [ ] Messaging: define per-user hide/mute semantics before adding routes.
- [ ] Notifications: complete cursor pagination and read-state behavior.
- [ ] Admin: maintain explicit role/permission/audit coverage for every sensitive operation.

### P2 — integration and operational readiness
- [ ] Replace unbounded or fixed-window list responses with cursor pagination where required.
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
