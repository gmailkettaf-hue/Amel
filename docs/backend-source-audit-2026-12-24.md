# AMAL — Backend source audit (2026-12-24)

**Repository:** `gmailkettaf-hue/Amel`  
**Branch:** `main`  
**Baseline:** `d6a33f18c80e5fa31b56c7e44581f6230efbdf62`  
**Method:** read-only inspection of current route, service, repository and module-contract files. This is not runtime or security certification.

## Confirmed source coverage

| Domain | Confirmed source behavior | Remaining work / boundary |
|---|---|---|
| Customers | Own profile GET/PATCH; address list/create/update/delete; customer-scoped SQL; first address becomes default; deleting default selects a replacement. | Test atomicity and concurrent default changes when validation is authorized. |
| Artisans | Own profile GET/PATCH; offerings list/create/deactivate; offering writes scoped by artisan ID. | Public discovery is bounded but returns offering-level rows, not a distinct artisan aggregate; no cursor. Confirm intended response shape before changing API. |
| Requests | Create, own-list, open-list and access-controlled detail exist. | Update/withdraw/close semantics require product approval; cursor contract remains open. |
| Reviews | Create only for a completed service owned by the customer; own and public artisan lists bounded to 100. | Edit/delete/moderation/response policy requires product decision; no cursor. |
| Messaging | Request/service-linked conversation creation; participant-scoped list/history/send; history bounded to 100; bidirectional block checks before send. | Per-user hide/mute/delete, attachments and pair-wide conversations require contract reconciliation; no cursor. |
| Notifications | Outbox consumption is bounded; event IDs are unique; own-list bounded to 100; mark-read is scoped by notification ID and authenticated user. | Cursor pagination, unread-count API and retention policy remain open. |
| Admin | Moderation decisions, audit listing, Outbox/DLQ visibility and replay, super-admin account role/status management are present in source. | Verify each sensitive action's permission/audit acceptance after validation is re-enabled. |

## Confirmed non-code blockers

1. Email verification and password recovery require a real email provider and delivery configuration; do not fake delivery or store reset tokens in plaintext.
2. SMS/OTP remains fail-closed pending an approved Algeria-capable provider and abuse controls.
3. Reels/ad media upload, ownership, scanning, storage and playback require the approved media lifecycle/provider/cost decision. Opaque `assetId` values do not prove an asset exists or is owned.
4. Payment, wallet, refund, billing and AMAL PAY require explicit financial/domain contracts and a real provider; never create simulated balances or payments.
5. Jobs & Recruitment remains a target domain without an implemented backend module; define ownership, lifecycle and API before coding.
6. Review moderation, conversation hide semantics, notification retention, request withdrawal and cursor contracts must not be invented from implementation convenience.

## Next safe implementation order

1. Resolve the artisan discovery response contract (one row per artisan vs one row per offering) and define a stable cursor shape across list endpoints before implementing pagination.
2. Implement only additive Customer/Artisan UI improvements that consume existing APIs and do not change domain semantics.
3. Extend Admin catalog and audit affordances only where existing route contracts already support them.
4. Defer provider-, schema-, payment- and policy-dependent work to explicit decision gates.

## Validation and side-effect boundary

No automated tests, typecheck, lint, architecture validation, build, CI, migration, D1 write, staging/production deployment, secret access or paid-service activation was performed for this audit. All findings are source-level only.
