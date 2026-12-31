# Admin
1. Purpose: moderation queue, auditable reports and case decisions.
2. Owned tables: admin_actions_log, moderation_queue, feature_flags.
3. Public API: registerAdminRoutes.
4. Commands/queries: create report, list moderation cases, assign/review/resolve/dismiss cases.
5. Events: Admin.ModerationReported, Admin.ModerationUpdated.
6. Dependencies: Accounts and Advertising through public APIs; other domain tables remain module-owned.
7. DoD: admin role, permission guards, bounded list and audit trail.


## Cross-module access remediation — 2026-12-24

- Admin metrics now call `getAccountMetrics`, `getAdvertisingMetrics`, and `getReelsMetrics` through the owning modules' public `index.ts` APIs.
- Super-admin account listing uses Accounts' `listAccountsForAdmin` query. Role/status changes use Accounts-owned prepared command statements, composed with Admin's own audit-log insert in one D1 batch. Accounts remains the sole owner of `users` and `user_roles`; Admin remains the sole owner of `admin_actions_log`.
- Dead-letter replay now uses `prepareOutboxReplay` from `@amal/events`; Admin no longer inserts directly into `_outbox`. The replay insert, DLQ deletion and Admin audit remain one D1 batch.
- The Admin route source was re-fetched and inspected: no SQL references remain to Accounts-owned `users/user_roles`, Advertising-owned `advertising_campaigns`, or Reels-owned `reels`. No direct `INSERT INTO _outbox` remains in Admin. Moderation cases now accept decisions only from `pending`/`reviewing`; closed states are terminal, repeated same-state decisions are idempotent, and state/audit/event writes are conditional and atomic.
- This is source-level conformance only. Tests, typecheck, lint, architecture validator, build and CI remain paused and were not run. Do not claim runtime or validator verification until the hold is lifted.


## Advertising moderation orchestration — 2026-12-31

- Admin owns the advertising campaign review HTTP command and its Admin-owned action-log record. Advertising exposes prepared campaign/creative state, Outbox and shared audit statements through its public module API.
- Admin composes those statements with its owned action-log insert in one D1 batch, preserving atomicity without cross-module SQL ownership violations.
- The existing API path is preserved for client compatibility. Review reason is retained in shared audit metadata and the Admin-owned action log.
