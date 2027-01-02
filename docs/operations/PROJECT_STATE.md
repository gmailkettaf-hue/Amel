# AMAL — Canonical Project State

**Last reconciled:** 2027-01-01; current main baseline `c03fa4a46ff63c8cc2d0b57855a3e61ae3146608` (documentation/source updates in progress)  
**Repository:** `gmailkettaf-hue/Amel`  
**Default branch:** `main`  
**Authority:** live source and environment evidence first; Constitution v6.21 and accepted ADRs for approved intent. This file is a navigation/status ledger, never a substitute for live verification.

## 1. Product and architecture decisions

- AMAL is a service and artisan marketplace initially targeting Sétif, Algeria.
- Backend: one codebase/Worker application using Modular Monolith + DDD + vertical slices. Each environment has its own D1 database binding named `DB`; dev, staging, production and loadtest databases are isolated. "One Worker" does not mean one shared database across environments.
- Frontend: one deployed Unified SPA in `apps/amal`, containing Core, Customer, Artisan, Reels, Advertising, Admin, Community and Organization as same-origin, lazily loaded workspace modules. Domain/source packages remain logically independent in the monorepo; they are not separate frontend runtimes or deployments. Legacy Pages origins redirect to the corresponding unified paths.
- Customer and Artisan are separate frontend/product experiences, with shared account/auth contracts. Do not revive the stale "one role-adaptive frontend" note from the 2026-12-22 snapshot.
- Core's approved home is one vertically scrollable page, initially 60% advertising display and 40% application entry points. It does not own business logic.
- Display is a future presentation-only concept, not a seventh implemented frontend: no `apps/display` package was found. Do not claim it exists or create it without a bounded approved scope.
- Reels is an independent product/application. Reels public viewing does not require login. Media storage/transcoding provider remains deferred pending a separate decision and explicit cost approval.
- Paddle is approved only for artisan platform subscriptions (Professional USD 10/month and Premium USD 20/month); it must not collect customer-to-artisan service payments (ADR-014).
- Commercial Advertising and Jobs & Recruitment are distinct product domains. Jobs has its own backend module and tables inside the existing Modular Monolith.
- No AMAL BRAIN or MCP transport/endpoints are part of the AMAL v1 product runtime (Decision D-015); internal modules use public TypeScript APIs and Outbox only for asynchronous work. This does **not** prohibit external developer/admin tooling such as GitHub MCP or Cloudflare MCP; those tools operate outside the product runtime and must not be mistaken for an in-product service or deployed AMAL component.
- No production deployment, destructive migration, paid provisioning, secret rotation or production D1 write without the applicable explicit approval and release gates. Never touch the unrelated Worker named `amel`.

## 2. Verified repository inventory (source-tree inspection, 2026-12-29)

- **GitHub branch protection:** the live branch listing reports `main` with `protected: false`; repository Rulesets returned an empty list. The branch-protection read endpoint is not accessible to the connected GitHub integration, so no claim is made about individual required checks. This remains a release-governance blocker. The available GitHub integration does not expose branch-protection write operations.

### Git branches

- The last live branch listing before this temporary task showed `main` as the only branch, at `a504fa930bde642aea80e8631dfe6d1d72f903c7`.
- This task created one temporary branch, `fix/production-hardening-2026-12`, for draft PR #175. It is not a permanent environment branch.
- The previous four-branch policy (`main`, `dev`, `staging`, `automation/pnpm-lockfile`) and the 51-name inventory in `qqqqe.md` are historical and must not be treated as current.
- `main` remains unprotected. Required PR checks, no force-push/deletion, and review rules are target settings documented in Constitution v6.17, not yet activated in GitHub.

### Frontend packages

| App | Package | Dev script | App-level Vitest script | PWA manifest/SW verified |
|---|---|---:|---:|---:|
| Core | `@amal/core` | yes | no | yes |
| Customer | `@amal/customer` | yes | yes | yes |
| Artisan | `@amal/artisan` | yes | yes | yes |
| Reels | `@amal/reels` | yes | no | yes |
| Advertising | `@amal/advertising` | yes | no | yes |
| Admin | `@amal/admin` | yes | yes | yes |
| Community | `@amal/community` | yes | no | no |

All seven packages have independent build/typecheck scripts. Each frontend now has its own deployment job and production-environment gate, even where two jobs share a workflow file.

### Backend modules

Thirteen implemented module directories were found, each with `module.md` and public `index.ts`:
Accounts, Admin, Advertising, Artisans, Catalog, Customers, Messaging, Notifications, Quotes, Reels, Requests, Reviews and Services.

Constitution §4.1 defines fourteen target domains. The thirteen implemented modules are Accounts, Catalog, Customers, Artisans, Requests, Quotes, Services, Reviews, Messaging, Notifications, Reels, Advertising and Admin. Jobs & Recruitment is now present as the fourteenth domain module at apps/backend/src/modules/jobs, with route registration and owned tables. Source implementation is present; CI, migration application and runtime acceptance must be verified independently.
- Separate Community backend: `apps/community-backend` is deployed in Staging as `amal-community-backend-staging`, uses its own `amal-community-staging` D1 database, and delegates account/session validation to the main staging backend. This is a separate service, not a fourteenth module in the main modular monolith; Community Production deployment remains unverified.

### Workflows and URLs

- Core Pages deployment: `.github/workflows/deploy-frontends.yml`.
- Customer and Artisan have independent deployment jobs in `.github/workflows/deploy-customer-artisan.yml`.
- Reels Pages deployment: `.github/workflows/deploy-reels.yml`.
- Advertising and Admin have independent deployment jobs in `.github/workflows/deploy-advertising-admin.yml`.
- Staging deployment pipeline: `.github/workflows/deploy-staging.yml` backs up/migrates and smoke-tests the main and Community Workers; `.github/workflows/deploy-staging-pages.yml` builds one `apps/amal` SPA and deploys it to `amal-core` plus legacy-origin redirects. Production unified Pages deployment is owned by `.github/workflows/deploy-frontends.yml`.
- Each of the six frontends has an independent build/deploy/verification job targeting its own Pages project. Some pairs share a workflow file, but not a job or deployment lifecycle. Production jobs require the `production` GitHub Environment.
- All production frontend deploy workflows now require the commercial release gate; Core additionally requires an explicit `workflow_dispatch` boolean approval. Pushes to `main` no longer deploy Core. Required reviewers on the GitHub `production` Environment remain unverified. The six production Pages apps retain their existing production origins; seven staging preview origins are recorded in the 2026-12-28 deployment section below.
- Backend CORS source includes Core and the standalone app origins; staging additionally includes Community. Staging runtime evidence is recorded below. Community production CORS and production runtime remain unverified; do not infer a production deployment.

## 3. Important verified gaps and contradictions

1. **PWA implementation:** the six PWA-enabled apps (Core, Customer, Artisan, Reels, Advertising and Admin) have manifests, the AMAL install icon, service-worker registration injected at build time, build-versioned precache caches, atomic precache installation, no forced `skipWaiting`, API bypass, cached-shell navigation fallback, and retention of the current plus previous cache. CI run `51652387905` verified those six built outputs. Community is a separate frontend and is not yet included in PWA acceptance. Real-device update/rollback acceptance and an interrupted-work test remain open; status: **IMPLEMENTED / CI VERIFIED; DEVICE ACCEPTANCE OPEN**.
2. **Frontend test parity:** Customer, Artisan and Admin declare Vitest coverage scripts. Core, Reels, Advertising and Community do not. Build/typecheck is not a substitute for meaningful app behavior tests.
3. **Jobs & Recruitment:** backend module, migration, API routes and schema tests are now present on main. CI, Staging migration application and runtime acceptance remain pending.
4. **CORS runtime:** staging preflight verification passed for Customer, Artisan, Reels, Advertising and Admin, and an untrusted origin was rejected (workflow run `51337069471`); current staging checks also verified Core↔Community and Community→main API origins (workflow run `52410502521`). Community production CORS and production runtime remain unverified.
5. **Core deploy trigger:** shared workspace changes must trigger Core rebuild because Core consumes shared packages. The Core workflow now includes `shared/**` in its path filters.
6. **Operational/commercial gates:** OTP remains fail-closed pending an Algeria-capable provider and superseding ADR. Edge rate limits, external alert delivery, privacy/e-commerce legal review under Laws 18-07 as amended by 25-11 and 18-05, media-provider approval, frontend test parity and real-user acceptance remain open.

## 4. Canonical references

- Product/architecture authority: `CONSTITUTION.md` (v6.15).
- Independent frontend decision: `docs/decisions/ADR-007-independent-frontend-applications.md`.
- Silent update decision and open acceptance criteria: `docs/decisions/ADR-009-pwa-silent-updates.md`.
- OTP provider gate: `docs/decisions/ADR-002-otp-provider.md`.
- Maintainability gap register: `docs/maintainability-hardening.md`.
- Frontend developer guide: `docs/frontend-development.md`.
- Local setup: `docs/development.md`.
- AI work protocol: `docs/operations/AI_WORK_PROTOCOL.md`.
- Session start: `docs/operations/START_HERE.md`.
- Decision history: `docs/operations/DECISION_LOG.md`.
- Current restart point: `docs/operations/SESSION_HANDOFF.md`.

## 5. Status vocabulary

- **VERIFIED:** current source, test, workflow or provider output directly supports the claim.
- **IMPLEMENTED / NOT VERIFIED:** source exists but required runtime/test evidence is missing.
- **PLANNED:** approved target not implemented.
- **BLOCKED:** a named prerequisite prevents safe progress.
- **UNKNOWN:** evidence is unavailable or stale.

## 6. Next execution order

1. **Validation hold:** do not run CI, tests, typecheck, lint, architecture validation or builds until the owner explicitly lifts the hold. The empty `.github/workflows/ci.yml` was deleted on 2026-12-24; restoring a validation workflow and executing it require explicit authorization.
2. Complete real-device PWA update, interrupted-work, failed-install and rollback acceptance for all six apps; the build-level implementation and CI contract now pass.
3. Add meaningful app-level tests and entry-point E2E smoke tests for Core, Reels and Advertising; verify parity for all six apps.
4. Complete CI validation for Jobs, then apply its additive migration to Staging after approval and verify publisher permissions, applications and seven-day expiry.
5. Staging CORS is verified for the five existing standalone origins and current Core/Community cross-origin paths; Community production CORS and production runtime remain pending an authorized production Worker deployment and preflight checks.
6. Verify production Environment required reviewers, complete Algerian privacy/e-commerce compliance, edge rate limits, OTP, media-provider and alerting gates, and complete real-user acceptance.

## 7. Safety and non-goals

- No production Worker deployment, production D1 migration or production D1 write was performed. One push-triggered Core Pages production deploy completed unexpectedly on commit `b930876b6802025ed26872f4c2e58859fe51c786` (workflow run `51366085560`) before the Core workflow was hardened; subsequent push-triggered Core runs are skipped, and all production frontend workflows now enforce the commercial gate.
- No database schema or migration was changed.
- No paid provider or media service was enabled.
- PWA source/build parity is implemented and CI-verified; do not mark device-level update/rollback acceptance complete until real-device evidence exists. Jobs source is implemented; CI, Staging migration and runtime acceptance remain open. OTP, observability, frontend test parity and commercial/legal gates also remain open.

## Identity and invariants

Canonical product and architecture invariants are listed in sections 1 and 7 above; Constitution v6.17 remains authoritative.

## Current blockers

PWA real-device lifecycle acceptance, frontend test parity, Jobs CI/migration/runtime acceptance, OTP provider, edge rate limits, external alert delivery, Algerian privacy/e-commerce legal sign-off, media provider approval, production Environment reviewers and real-user acceptance remain open. The commercial gate is intentionally false.

## Workstream order

Execute the ordered workstreams in section 6; CI and exact-SHA validation precede release activity.

## State update rule

Update this ledger only from current repository, CI, deployment or provider evidence. Mark source-only changes as unverified until runtime evidence exists.


## Source-only progress after the 2026-12-23 reconciliation — 2026-12-24

The following additions were committed directly to `main` after the recorded baseline. They are source changes only; no deployment or runtime verification is implied.

- Authentication: normalized email identifiers to lowercase in Admin and Reels sign-in. Customer, Artisan and Advertising already normalized them.
- Outbox: notification consumer now records bounded failures and transitions exhausted events to `failed`; maintenance preserves `partition_key` in DLQ; migrations `0023_reel_publication_audit.sql` and `0021_outbox_dlq_replay.sql` were added. Admin now has protected queue/DLQ visibility and replay for records with partition metadata.
- Reels: follow targets are validated against active account roles/profiles; self-follow is rejected; view counting is deduplicated per viewer per 24-hour window; likes/comments/reports recheck active publication/distribution state in SQL; Mux direct-upload CORS uses the validated request origin; admin publication decisions have a dedicated audit table and protected read endpoint.
- Admin: super-admin-only user listing, account suspension/reactivation and role assignment (excluding super_admin grants) were added with audit/outbox records. Campaign review queue now includes creative metadata. Admin UI includes campaign review, Reels publication audit, account management and Outbox DLQ tools.
- Customer: profile preferences and saved-address management are now surfaced in the Customer UI.
- At the earlier source-only review, migrations `0021_outbox_dlq_replay.sql` and `0023_reel_publication_audit.sql` had not yet been applied. The 2026-12-24 live database audit below supersedes that snapshot.
- By the user's explicit instruction, CI and all tests remain paused. `.github/workflows/ci.yml` was deleted on 2026-12-24 because GitHub registered zero-job push runs despite its manual-only definition. Do not restore or run CI, tests, typecheck, lint, architecture validation or builds until the user explicitly authorizes validation.
- No Staging or Production deployment occurred in this pass. Production remains separate and requires explicit approval.

### Still blocked or not implemented

- Email verification and password recovery: no email sending provider/binding is configured. SMS/OTP remains fail-closed outside permitted development bypass until an Algeria-capable provider is selected and configured.
- Full media governance and ad asset upload/inspection: D-008 / ADR-005 requires an approved media lifecycle and explicit provider/cost approval. Current Mux Reels polling is not a complete platform media system.
- Advertising budget enforcement, pricing/billing, payment/refunds, and campaign frequency/targeting require an approved pricing/payment contract and real provider; no fake financial flows are permitted.
- Jobs backend source has been added; Staging migration and end-to-end UI remain pending. Artisan social publishing/analytics and remaining Admin catalog/financial operations remain incomplete.
- Real-device PWA update/rollback acceptance, frontend test parity for Core/Reels/Advertising, external alert delivery, edge rate limits, legal/compliance sign-off, and real-user acceptance remain open.

This section supersedes earlier statements in this file that no migrations were changed; those statements describe the 2026-12-23 reconciliation only.


### Further Admin catalog UI update — 2026-12-24

- Admin now exposes creation of bilingual service categories and service catalog items through the existing Catalog API and `catalog:manage` permission. This is source-only and untested; edit/deactivate/reactivate flows and production/runtime behavior remain open.


### Further moderation and audit UI — 2026-12-24

- Admin now exposes Reels reports, the general Admin action log, catalog category/item creation, and Advertising campaign creative metadata in review screens. Reels now loads the authenticated user's followed-publisher state on session restore/sign-in.
- These are source-only additions; no tests, CI, builds, migrations or deployments were run. The remaining provider/domain/device acceptance blockers listed above still apply.


### Further product-surface additions — 2026-12-24

- Admin now has Reels report review, a general admin-action audit view, and catalog category/item listing, creation, activation and deactivation through protected Catalog APIs.
- Reels now loads the authenticated user's followed publishers through a new read endpoint. Reels publication transition feed cleanup was corrected so soft-deleted reels are removed after the state transition even when no audit statement follows it.
- Advertising campaign review screens show creative metadata and prevent approval when the creative list does not match the stored count.
- All of the above remain source-only and untested; no migration, CI, build, Staging or Production deployment was run.


### Easy mobile navigation improvement — 2026-12-24

- Customer app now has a persistent mobile bottom bar for Home, Discover, Service Request, Messages, and Account.
- Artisan app now has a persistent mobile bottom bar for Home, Requests, Services, Messages, and Professional Profile.
- Bars are mobile-only, use safe-area padding, and preserve the existing desktop navigation and app boundaries.
- Source-only change; tests/builds were not run. No API, schema, migration, service provider, or deployment changed.


### Reels feed loading-state improvement — 2026-12-24

- Reels now distinguishes the initial feed request from a genuinely empty feed.
- A loading status is shown while the first page is being fetched; the empty-feed message appears only after a successful empty result (or after loading has ended with no items).
- Refreshing the first page reuses the loading state; pagination retains its separate loading indicator.
- Source-only UI change. No API, database, media provider, migration, test, build, CI or deployment was changed/run.

- Follow-up: failed initial feed requests now show a retry action instead of presenting a false empty-feed state. Verified in source; tests/builds not run.


### Customer unread-notification navigation badge — 2026-12-24

- Customer mobile navigation now shows the count of unread in-app notifications on the Account destination, capped visually at `99+`.
- The count derives from the existing notifications response and updates when a notification is marked read. Customer sign-out clears the in-memory notification list.
- No conversation unread count was added: the current conversations API response inspected for this change does not expose a verified per-user unread count.
- Source-only; no tests/build/CI/runtime validation was run.

- Follow-up: the Artisan mobile Profile destination now displays the same unread in-app notification count, and sign-out clears its in-memory notification list. Both Customer and Artisan badges use existing notification data; neither invents a message unread count.


### Accessibility improvements — 2026-12-24

- Added consistent visible keyboard-focus outlines and `prefers-reduced-motion` handling to Customer, Artisan, Reels, Advertising and Admin styles. Core already had both patterns; it was inspected and left unchanged.
- Added alert semantics to the Artisan and Admin sign-in error messages so assistive technologies announce authentication failures. Customer sign-in errors already had alert semantics.
- Source files were re-fetched from `main` and the changes confirmed. No tests, build, CI, browser/device acceptance or deployment was run.


### Reels sign-in dialog accessibility — 2026-12-24

- The Reels sign-in overlay now exposes dialog semantics (`role="dialog"`, `aria-modal="true"`, and its existing labelled heading).
- The close control is explicitly `type="button"`, preventing accidental form submission if markup is later rearranged, and sign-in errors are announced with `role="alert"`.
- The source was re-fetched from `main` to verify the update. This is a semantic accessibility improvement only; keyboard focus trapping/initial focus behavior has not been implemented or audited. No tests/build/CI/runtime checks were run.


### Reels sign-in modal — focus management completed — 2026-12-24

- Added initial focus to the first enabled control when the Reels sign-in dialog opens.
- Added a keyboard focus trap for Tab/Shift+Tab, Escape-to-close behavior, and restoration of focus to the previously active element when the dialog closes.
- Background page scrolling is disabled while the dialog is open and restored on cleanup.
- Login entry buttons announce that they open a dialog. The PWA install-help toggle is now associated with its controlled help region via `aria-controls`.
- Source files were re-fetched from `main` after changes. No automated tests/build/CI, screen-reader audit, or browser/device runtime test was run.


### Explicit form button semantics — 2026-12-24

- Declared explicit `type="button"` for action/navigation controls and `type="submit"` for form submission controls across Customer, Artisan, Admin, Advertising and Reels.
- Re-fetched and scanned the five application entry files: every button now has an explicit supported type, and no non-action button inside a form was assigned `type="button"`.
- This prevents browser-default submit behavior from triggering unintentionally when action buttons are used near forms. No tests/build/CI or browser runtime verification was run.


## Incremental UI reliability update — 2026-12-24

- Reels comment panels now distinguish loading, successful empty results, and request failure. A failed comment fetch exposes an explicit retry action; comment submission refreshes through the same loading/error-aware path.
- This is a frontend resilience improvement only. It does not change the Reels API contract, persistence model, or authorization.
- Verification: source re-fetched after commit `7ba6ef33dbdbb3eeb8892b23f4a6ced8ec780fa6`; no test, typecheck, build, or CI was run under the current test hold.

- The Reels comment composer input now has an explicit accessible name (`aria-label="اكتب تعليقاً"`). Source commit: `cf738ad1a813efc0514b98599dbd6078fbff0cb7`.

## Authentication accessibility follow-up — 2026-12-24

- Customer and Artisan sign-in forms now expose browser autofill semantics for account identifiers and context-sensitive password autocomplete (`current-password` for login, `new-password` for registration).
- Customer and Artisan OTP fields identify one-time codes to supported password managers and mobile keyboards; registration name fields expose the name autocomplete token.
- Customer, Artisan and Admin notification lists expose polite live-region semantics so asynchronous list updates can be announced by assistive technology.
- Admin sign-in password field now identifies the current-password autocomplete purpose.
- Source files were re-fetched from `main` after the updates. No API, database, deployment, or provider changes were made. Tests/build/CI and real screen-reader/device checks were not run.

## PWA installation resilience — 2026-12-24

- `apps/core/src/InstallButton.tsx`: the install action now handles browser prompt failures without an unhandled rejected promise, provides a clear accessible error, and falls back to manual installation instructions when the user dismisses the native prompt. The control is disabled once installation is confirmed, and the `appinstalled` event clears stale errors.
- `apps/core/src/style.css`: added disabled-state and error-message presentation.
- Commits: `eec1fc584007b0060e2637502a8d2da96044a6ef`, `74ff8fd7cdbdcfb9dfdf7390f4bf941a48e11aae`, `8286e3ca7432e9ea9d8bb23e8f03b7deb1811aa8`.
- Verification: source files re-fetched from `main`; no test/build/CI or real browser installation flow was run.

## Reels concurrency and external-link hardening — 2026-12-24

- `apps/reels/src/App.tsx`: added request-version guards to comment loading so a slower response for a previously opened Reel cannot overwrite the currently selected Reel's comments or loading/error state. Closing the active comments view invalidates the pending request. Comment submission captures its target Reel and refreshes its comments only if the comments view has not changed while the request was in flight.
- Reels follow controls now expose an explicit accessible name, and comment toggles expose `aria-expanded` plus a count-aware accessible name.
- `apps/core/src/App.tsx` and `apps/advertising/src/App.tsx`: external links opened in a new tab now explicitly use `rel="noopener noreferrer"`.
- Commits: `ae2dbb688a8ba58961a220d66bb957f47eb0e7a8`, `ea1b20c5e1d9bf54c0b70a922aaa136b89584bed`, `8f901023303e67b7f1823ec792859cb44ddafa28`, `23d1825dd4e48eeed21ee539fa86391b1dbdc9d5`.
- Verification is source-level only; tests/build/CI and browser/screen-reader validation were not run.

## Messaging request-race protection — 2026-12-24

- Customer and Artisan conversation panels now track the active conversation and a monotonically increasing request version. A delayed message-history response from a previously selected conversation is discarded instead of replacing the currently open chat.
- Switching conversations clears the previous message list while the new history is loading, preventing messages from the previous conversation from appearing under the newly selected conversation.
- Message submission captures the conversation ID and message text at submit time. Completion clears only the same unchanged draft and refreshes the conversation only if it is still active; switching chats while sending no longer redirects the refresh to another conversation.
- Customer artisan search and category-filter requests now use a request version so older responses cannot overwrite newer search results or clear the newer request's loading state.
- Commits: `c8484059be7ccccb40360dc98f5376f659abd4b3`, `be6689467b7fa78e9be02f311b1efd15e34954c7`.
- Automated checks remain on hold; no tests/build/CI or browser validation were run.

- `apps/admin/src/App.tsx`: the moderation dashboard's external creative-destination link now explicitly uses `rel="noopener noreferrer"` when opening a new tab. Commit: `6cb65776e7a065238e58b4a90921253360ff3d9b`.

- Follow-up correction: initialized the Customer conversation/search request-version refs at component scope. Commit: `21d22e378edaf9857601c9cf6f164d93debdf4f7`.


## Advertising and Reels request ordering — 2026-12-24

- `apps/advertising/src/App.tsx`: creative-list requests now use monotonically increasing request versions. A slower response for a previously selected campaign cannot replace the active campaign's creatives or overwrite its error state. Clearing the selection and signing out invalidate pending requests. The active campaign ID is tracked synchronously so a completed create-creative request does not switch the user back to a campaign they navigated away from.
- Advertising campaign and creative forms now capture their form element before awaiting the API, then reset that captured form after success; this avoids relying on the synthetic event's `currentTarget` after an asynchronous boundary.
- `apps/reels/src/App.tsx`: feed requests now discard stale initial-feed and pagination responses after a newer feed reload begins, preventing an older page from replacing or appending to a newer feed.
- Commits: `15bd18397170e6fc7bcf2a89623b621caa56defd`, `409aaf36518bb5813032643c90a9dca15ce16f71`, `5119a88395d66856b06a868ba7e85afa8bfbb350`.
- Source-level verification only; tests, typecheck, build, CI, and browser validation remain intentionally unrun under the current test hold. No API, database, provider, or deployment changes were made.


## Workspace and library request ordering — 2026-12-24

- Advertising workspace refreshes now carry a request version across campaign, review-queue, and report loading. Responses and loading/error state from an older refresh are ignored; signing out invalidates pending workspace and creative requests.
- Reels following and personal-library loads now discard stale responses. Signing out invalidates pending following/library requests and clears the personal library, preventing data from a previous session from repopulating the signed-out view.
- Commits: `953b2fb9117679862a1e4ce164b6158972394eb9`, `9f766f8686d0ed40f22beac7aa68482a69a535df`.
- Source-level review only; automated checks remain on hold. No API, database, provider, or deployment changes were made.


## Admin dashboard refresh isolation — 2026-12-24

- `apps/admin/src/App.tsx`: dashboard loads now carry a request version. The sequential moderation, notification, Reels, advertising, user, outbox, catalog, audit, and metrics responses are applied only while that refresh remains current. A newer refresh supersedes the older one, and sign-out invalidates pending loads and clears all session-scoped dashboard data.
- Commit: `7e25ae37e7371da166df988a74bc4e7d5ed59dab`.
- Source review only; no tests/typecheck/build/CI or browser validation. No API or database changes.


## Artisan dashboard refresh isolation — 2026-12-24

- `apps/artisan/src/App.tsx`: the main artisan dashboard load now uses a request version and discards stale multi-resource responses. A newer refresh supersedes the previous load; signing out invalidates the pending load and conversation-history request and clears session-scoped artisan data.
- Commit: `1556d5644ff0b91794b0d55184b4f30591340134`.
- Source review only; no tests/typecheck/build/CI or browser validation. No API, database, or deployment changes.


## Customer session isolation and shared app recovery — 2026-12-24

- `apps/customer/src/App.tsx`: request-version guards now protect customer requests, profile, addresses, notifications, conversations, and per-request quotes from stale responses. Sign-out invalidates these requests and clears private account data. Public discovery results are preserved after sign-out.
- `shared/ui/src/index.ts`: refresh-session requests are versioned. A refresh that completes after logout or a newer login cannot restore/overwrite the session. Logout clears local credentials immediately and invalidates any in-flight refresh before requesting server-side revocation.
- `shared/ui/src/index.ts` and the Customer, Artisan, Admin, Reels, and Advertising entry points: added a shared React error boundary with an accessible recovery screen, preventing uncaught render errors from leaving those applications blank. Core retains its existing boundary; its retry button now has an explicit button type.
- `apps/core/src/App.tsx`: sponsored inventory ignores stale responses and records the first creative impression at most once per mounted page instance, including React Strict Mode effect replays.
- Commits: `fd24bbb19dd0ff042b634b794b269cbddb3baade`, `3e44a391d09b691eebf32337541e5558eeb7d8db`, `2d4f1cfb2f8ec329ded0ac424eac6735b10c6b95`, `60f8c0c1f85fdb7d781356a51af129ca668a5954`, `d266067df3cd6b71da065b1febcbd7087bcd49c6`, `102fc3d586d620faf59b02e97d4a9032fb1764de`, `7c0b0ce2bc5950ccc784ca99a2671a5437bd06a8`, `ef20d0e7a68c67e7d7ab7c6eeb32bab569abc4d2`, `6a4c999b2f134d2915495122e33906b2cdcfa7f0`, `302a37bae65986eb79aa8c63bb1426cf2a2bb194`, `cab13730586b8ad8cac6f52ba8ddb260067edef1`, `4d7dc9befc69758588989c7cb295677e889612ea`, `1a322df4f543ded483eeae6397f6113496570298`.
- Source review and GitHub re-fetch verification only. Tests, typecheck, build, CI, and browser checks remain unrun under the active test hold. No schema, migration, external provider, paid service, or deployment changes were made.


## Account-bound API retries and resilient local logout — 2026-12-24

- `shared/ui/src/index.ts`: API calls capture the active session generation. A delayed 401 from a previous session cannot trigger a refresh or retry using a different account's credentials. A retry is allowed only when the original session is still current and the refreshed credentials still match the returned session.
- Logout clears local credentials and invalidates in-flight refreshes immediately. Server-side revocation is attempted, but a network failure no longer prevents the application from completing its local sign-out flow.
- Commits: `8a3098905f55d244eea2b8942812ffe79664d3fd`, `f6ff7d9c43a31d825da29160774535d4382aee39`.
- Source review only; automated checks remain on hold. No API route or database changes.


## Authentication endpoint and Reels interaction guards — 2026-12-24

- `shared/ui/src/index.ts`: login, registration, OTP verification, and refresh endpoints are excluded from automatic 401 refresh/retry handling. These account-entry requests are no longer replayed through a pre-existing session.
- `apps/reels/src/App.tsx`: a comment submission is bound to the Reel and draft active at submission time. Switching or closing the comments panel prevents the delayed response from clearing a newer draft or refreshing the wrong comment panel. Pagination also blocks duplicate requests for the same cursor before React state updates.
- Commits: `0c2981af4c7e84c0d5e95e28abcd694eda58a81f`, `41a45703072c16ca5db5c05df62570fc46bd2d5b`, `c67a73c6e9a9f219cf67ac06004fc350a51fbc71`.
- Source review only; tests/typecheck/build/CI remain on hold.


## Sign-out private-state cleanup — 2026-12-24

- Customer sign-out now clears profile preferences, private form drafts, address inputs, message drafts, and authentication inputs while preserving public artisan discovery results.
- Artisan sign-out clears profile fields, service/quote drafts, message drafts, and authentication inputs in addition to account data.
- Admin sign-out clears authentication inputs, catalog form drafts, search text, and transient notices/errors alongside dashboard data.
- Reels sign-out clears account-specific like/follow state, comment and upload drafts, selected upload file, and credentials.
- Advertising sign-out clears the account identifier, password, notices, and workspace state.
- Commits: `a133d2ea2d340923b83cda9486eff6448c9d1a9b`, `cd16c6c8f378e3fc84b52f7f394f1d4731ae0c60`, `831d67b4da472cf87cc421a8058835ccf1f2f69f`, `7f2039781f3e028a66663385f68ec7931bd0ff17`, `7ad5f94157c5c93a7ae0afef0ca4e3cbbcc24e48`.
- This is client-side privacy cleanup; public discovery remains available after customer logout. Automated checks remain on hold.


## Reels action/session isolation — 2026-12-24

- `apps/reels/src/App.tsx`: likes, follows, comments, Reel submissions, and long-running video uploads now capture the active session-action generation. Responses from actions started under a prior session are ignored after sign-out or a subsequent login; stale errors and upload status cannot overwrite the next session's UI. Sign-out invalidates pending comments/library/follow requests and resets upload state.
- Commits: `d3559f7b3e32f8acca4b6628b719f84a25a42405`.
- Source review only; tests, typecheck, build, CI, and browser validation remain unrun under the active test hold.


- Follow-up: comment submission errors are also scoped to the same active Reel and session generation; a failed request from a Reel that has since been closed or switched no longer displays an unrelated error in the new panel. Commit: `b7a6e40cf1aed100d249ea3533239753af3ed7a7`.


## Session isolation, navigation accessibility, and PWA hardening — 2026-12-24

- `shared/ui/src/index.ts`: authenticated API responses are now bound to the session generation that initiated them. Responses from a replaced or signed-out session are rejected with the typed `StaleSessionRequestError`; Customer, Artisan, Admin, Reels, and Advertising suppress this expected cancellation rather than displaying a misleading error in the next session.
- Customer and Artisan brand links now return to their actual `#home` section; Admin brand links return to its application root instead of a no-op `#` anchor.
- Reels: the media player now exposes an accessible title/label, and its feed/library navigation buttons expose their selected state through `aria-pressed`. The external Mux player script is deferred to avoid blocking HTML parsing.
- All six application static hosting header files now set `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `X-Frame-Options: DENY`, while preserving existing cache directives.
- All six checked-in public service-worker fallbacks use a new cache namespace and cache same-origin shell/assets after successful fetches, enabling offline reuse of assets not present in the initial fallback precache. Production builds continue to generate their versioned worker through `scripts/amal-pwa-plugin.mjs`, which precaches the emitted build assets.
- Commits include: `4aea7f237f1bcec32f75ad10ff54cab54db1a484`, `0e8093571343ba82c6bfbd6c70b678aea895fc91`, `edf1ebfc17fa2a62a9fbd7138978a94cfd1467a7`, `3a3b56464a483f35f2b01500f7d668476464699d`, `f4fee79cbf9cca4e58aa80e020541ae17f785784`, `a4cc7e297f9133fba546eda7b80b058471ea3efe`, `e52ba0b8603fa7c185629349e4aa9a652003819d`, `9f91783e9858922eb28393fe3a9949d2b9b3126b`, `4c4c0d721ca9183d9d1980d319ff6a1942f6cb15`, `c83687b7a4d09a5422c0be02aa14511ad62f64dc`, `7877ab7d690abdda860651a92ecc77701e3a978b`, `ae01e8e7291c9dd42b22a042264a0d5a41647c6e`, plus the six service-worker and six static-header commits from this review.
- Source re-fetch verification only. Automated tests, typecheck, build, CI, and browser checks remain unrun under the active test hold. No API routes, database schemas, migrations, deployments, or paid services were changed.


### Additional auth hardening — 2026-12-24

- Account rate-limit metadata now trusts only Cloudflare's edge-provided `CF-Connecting-IP`; it no longer accepts a client-supplied `X-Forwarded-For` value, which could be spoofed to evade IP-based throttling. Requests without the trusted header share the explicit `unknown` bucket.
- Shared API response isolation now checks the session generation for every in-flight API call, not only calls that began with an access token. This also prevents anonymous/public requests started before sign-in or account replacement from applying stale results afterward.
- Commit: `4ee39701dc118ed91cfc068120525e3776e7334d`; `7b10d93bd9f30b2274defc325682f09ce59a3c59`.


## Frontend integration, async-state, and accessibility review — 2026-12-24

Source review baseline: `8733be7ec992b4dac810dd8c7d41f06cba6c11a8` on `main`. This pass reviewed the six frontend application entry surfaces, shared API/session client, styling/accessibility conventions, and the frontend API paths against the registered backend routes.

- Shared API client: re-check the session generation after parsing both successful and failed response bodies. A logout or account replacement during `response.json()` can no longer allow a stale payload/error to escape as if it belonged to the current session.
- Customer and Artisan messaging: switching conversations clears the previous conversation's unsent draft. A delayed send response clears a draft only if its conversation and draft generation are still the same, preserving text entered after submission or in another conversation.
- Customer: initial public discovery failures are surfaced instead of silently appearing as empty content; expected stale-session cancellations are suppressed. Private request/service loading now has an explicit status announcement.
- Artisan: the initial dashboard load now exposes an accessible loading status rather than presenting empty-state content as if loading had completed.
- Admin: failures in optional dashboard sections (Reels moderation/reports/audit, advertising review, user listing, Outbox, catalog, admin audit, and metrics) are collected and shown as a partial-load warning instead of being indistinguishable from genuinely empty datasets.
- Advertising: failed per-campaign report requests are no longer silently dropped; partial reporting failures are surfaced while successful campaign reports remain available.
- Customer, Artisan, and Admin: a restored session that lacks the app's required role is locally logged out rather than left resident behind a signed-out screen.
- Static cross-checks: all inspected internal hash links resolve to an element ID; all inspected buttons declare an explicit type; external new-tab links include opener isolation; keyboard focus-visible and reduced-motion rules are present in the six app stylesheets. Frontend API paths reviewed in this pass correspond to registered backend route families; no route mismatch was identified in the inspected paths.

Status: source changes committed directly to `main` and the edited files re-fetched from GitHub. No tests, typecheck, build, CI, browser/device checks, D1 changes, migrations, deployments, provider activation, or paid services were performed. Automated verification remains paused under the user's instruction. Treat these changes as **SOURCE UPDATED / NOT FUNCTIONALLY VERIFIED**.


### Media contract reconciliation — 2026-12-24

A source/decision cross-check found an unresolved conflict that must not be silently treated as approved:

- Accepted ADR-005 says image/file uploads and storage are deferred for MVP and requires a superseding media-lifecycle decision.
- The current source tree nevertheless contains a Mux-backed Reels direct-upload/status-polling path (`apps/backend/src/modules/reels/mux.routes.ts`, `mux-video.service.ts`, and `apps/reels/index.html`) plus migration `0021_mux_media_assets.sql`. The live 2026-12-24 ledger confirms `0021_mux_media_assets.sql` is applied in production, staging and loadtest. The separate `0021_outbox_dlq_replay.sql` is applied in staging/loadtest but not production.
- This code presence is not approval to enable Mux in a release, and it is not a complete media platform: image portfolios, advertising assets, moderation/scanning, retention/deletion, orphan cleanup, provider-cost approval, and full lifecycle operations remain unresolved.
- Keep the source path and ADR conflict visible; do not add credentials, provision R2, apply migration 0021, or claim production media readiness without an explicit superseding decision and verification.

### Browser token-storage security review — 2026-12-24

- The shared frontend session client persists the refresh token in `localStorage`; the access token remains in module memory. A successful same-origin script injection could read the persisted refresh token.
- A restrictive Content Security Policy was added to all six Cloudflare Pages `public/_headers` files. It blocks inline script execution and limits script sources to same-origin, with the Reels app additionally allowing the verified jsDelivr Mux player script. Styles retain inline support for existing UI behavior; media, images, fonts, and API connections retain HTTPS access for the current provider integrations.
- CSP is defense-in-depth, not a replacement for an HttpOnly refresh-token cookie. A cookie migration would require coordinated backend, CORS, CSRF, session restore, and logout design; it is not silently introduced in this pass.
- No browser/CSP report-only validation, build, tests, CI, deployment, D1 migration, or provider activation was run under the active hold. Treat the header change as source-updated and runtime-unverified.


## PWA registration / CSP integration correction — 2026-12-24

- Source review found a concrete integration defect: `scripts/amal-pwa-plugin.mjs` injected Service Worker registration as an inline script, while the six Pages CSP policies use `script-src 'self'`; browsers enforcing CSP would block that inline registration.
- The build plugin now emits `pwa-register.js` as a same-origin external script, injects it with `defer`, and includes it in the versioned precache. The CSP remains restrictive; no `unsafe-inline` script exception was added.
- This is a source correction only. No build, test, CI, browser, device, deployment, or runtime registration verification was run because the automated-check hold remains active.


## Atomic login-throttling race correction — 2026-12-24

- Source review identified a time-of-check/time-of-use gap: account failed-login count was read separately from insertion of the IP-scoped attempt, allowing concurrent requests from different IPs to pass the account threshold check before any failure row existed.
- Added `AccountsRepository.recordLoginAttempt`, which inserts the attempt only when both the IP ceiling (10 / 15 minutes) and account-failure ceiling (5 / 30 minutes) pass in the same D1 statement. A successful credential check marks its reserved attempt successful; unsuccessful attempts remain counted.
- Added a regression test for six simultaneous failed attempts from distinct IPs against one identifier; expected five unauthorized responses and one rate-limit response. Test added but not executed under the active automated-check hold.
- The atomic reservation conservatively counts in-flight login attempts as provisional failures until successful authentication marks them successful. No migration is required. Source re-fetch only; no test/build/CI, deployment, or database operation was performed.


## Media-provider activation guard — 2026-12-24

- The existing Mux upload/status routes contradicted the accepted ADR-005 deferral by becoming available whenever credentials happened to be present.
- Added an explicit MUX_UPLOADS_ENABLED=true gate to both route handlers. The default (unset/false) is fail-closed and returns service unavailable, even if Mux credentials exist.
- Added the optional binding to the backend environment type and documented the requirement in the Reels module. No environment binding or secret was configured; no provider call, D1 write, migration, deployment, build, test, or CI was performed.
- This is a source-level safety guard, not a completed media lifecycle. The live 2026-12-24 ledger confirms `0021_mux_media_assets.sql` is applied in production, staging and loadtest; that schema migration does not enable Mux or supersede ADR-005. The media deferral remains authoritative.


## Backend authorization source audit — 2026-12-24

Reviewed the account/session guard and the Accounts, Requests, Quotes, Services, Messaging, Reels, Advertising, Customers, Artisans, and Admin route families. This was a source review only.

### Controls confirmed in source
- Every authenticated request verifies the bearer token, then reloads the account's active status and current role assignments from D1; stale JWT role claims therefore do not independently grant access after suspension or role changes.
- Refresh-token rotation deletes the prior session and inserts the replacement in one D1 batch; logout deletes by token hash. Existing route tests cover single-use rotation and logout revocation, but remain unexecuted under the test hold.
- Request reads are scoped to the owning customer; quote listing/decisions verify request ownership; conversation history and sending verify participant membership; service reads and status changes scope the service to one of its two participants.
- Messaging send checks blocks in both directions. Reels publisher management checks publisher ownership, while moderation routes require admin role and moderation permission. Admin account changes require super-admin access and are audited.
- Advertising campaign and report reads are owner-scoped; campaign moderation requires admin role and moderation permission.

### Remaining limitations / unresolved decisions
- Cloudflare edge rate-limiting rules were not verified against the live Cloudflare account. D1 application throttles are present, but do not claim that edge protection is configured.
- Production OTP delivery remains unconfigured and fails closed. The fixed development OTP is available only in dev/test or with the explicit staging bypass; staging bypass must remain disabled outside controlled testing.
- Advertising creative input currently accepts an opaque assetId without proving that the referenced asset exists, belongs to the campaign owner, or passed media review. Campaign approval is present, but this does not constitute media ownership/scan validation. Keep advertising media delivery disabled until a complete media-lifecycle decision and asset ownership contract exist.
- Messaging currently exposes participant history/send/list routes; conversation hiding/mute lifecycle and per-user deletion semantics require a separate product-contract check before being described as implemented.
- No automated checks, builds, runtime tests, Cloudflare configuration changes, migrations, or deployment were performed. This audit does not certify runtime security.

### Frontend delivery and live Cloudflare configuration audit — 2026-12-24

Read-only follow-up against the current `main` source and connected Cloudflare account:

- All six Pages applications have a restrictive `script-src 'self'` CSP. Reels additionally permits the jsDelivr origin required by its external Mux player script. Their checked-in service workers use app-specific cache prefixes, precache the shell, bypass API requests, use cached-shell navigation fallback, and do not force `skipWaiting`. This is source inspection only; no browser/device lifecycle acceptance is implied.
- **Staging Core navigation is misconfigured in source:** `.github/workflows/deploy-staging-pages.yml` sets the staging API URL but does not set the five `VITE_*_APP_URL` destinations consumed by `apps/core/src/config/apps.ts`. Core therefore falls back to relative paths such as `/customer/` and `/reels/` instead of linking to the independently deployed staging Pages origins.
- **Staging-to-production navigation leak:** Advertising and Reels hard-code `https://amal-core.pages.dev/` in their back-to-Core links. On the staging Pages preview origins, these links escape to production Core. The relevant source/workflow files were not changed because any app/workflow change could trigger a deployment; record this as a source-level integration defect for a separately authorized fix.
- Live Cloudflare read-only inventory returned **zero Zones**. The account ruleset listing contains only the Cloudflare Managed Free Ruleset and no custom account ruleset. Consequently, zone-level Edge Rate Limiting rules cannot be confirmed in this account; keep Edge rate limiting **UNVERIFIED / BLOCKED BY NO CONNECTED ZONE**, not configured.
- The account's Worker inventory includes `amal-backend`, `amal-backend-staging`, `amal-backend-loadtest`, `amal-github-branch-mcp`, and a separately named `amel` Worker. The `amel` Worker was not inspected or changed and remains outside this work.
- No Cloudflare resources, rules, Workers, Pages projects, DNS, or settings were changed. No deployment, migration, build, test, typecheck, lint, or CI was run.

Status: **READ-ONLY SOURCE/PROVIDER AUDIT**. The staging navigation defects remain open pending an authorized source correction and staging verification.


### Live Worker, D1 migration and observability reconciliation — 2026-12-24

Read-only checks against Cloudflare API and the production/staging/loadtest D1 databases supersede earlier statements that the newer migrations were unapplied everywhere and that native Worker logs were enabled.

- **Deployed Worker versions:** production `amal-backend` is on version 12, created 2026-12-24 09:28 UTC; staging `amal-backend-staging` is on version 72, created 2026-12-24 15:06 UTC. The later main-branch changes introducing Advertising event integrity (commit `949fa71964f282ee6faeee0d34f347f37722003f`, 12:09 UTC), Reel publication audit migration (commit `8daa55e0c20d4113e8bb7e0aa93c4ba70e6940ff`, 12:19 UTC), and Outbox DLQ replay metadata (commit `c3e90083002c60c5985b24f55e0809d20024dfeb`, 12:24 UTC) postdate the current production Worker version. Staging's deployed version postdates them, but no exact Git SHA-to-Worker-version attestation was available.
- **Live migration ledger:** production D1 has 21 applied migration records; staging has 25; isolated loadtest D1 has 24. The repository currently contains 25 migration files. Staging has accepted the distinct `0020_*` and `0021_*` filenames as separate migration records; duplicate numeric prefixes did not cause a D1 filename collision. Do not rename or renumber already-applied migrations.
- **Production schema drift confirmed by read-only SQL:** production lacks `advertising_event_rate_limits`, `advertising_events.event_nonce`, `_outbox_dlq.partition_key`, and `reel_publication_audit`. Staging contains all four schema elements. The missing functional migrations are `0022_advertising_event_integrity.sql`, `0021_outbox_dlq_replay.sql`, and `0023_reel_publication_audit.sql`; production also lacks the no-op placeholder `0020_reel_publication_audit.sql`. Current `main` source references the missing Advertising and DLQ columns/tables and the Reel audit table. **Do not deploy current main to production or run these migrations until the user explicitly authorizes a production change and a coordinated migration/deployment plan is approved.**
- Loadtest D1 has all current migrations except `0023_reel_publication_audit.sql`; it is not evidence of production readiness.
- **Worker observability correction:** Cloudflare's live Worker architecture/settings report Logs disabled and Traces disabled for both production and staging; production and staging Worker settings also report `logpush=false`. This contradicts older checklist entries claiming native invocation logs/traces were enabled. External log export and alert delivery are also not verified. Query-string redaction is not verified.
- **Staging OTP guard:** the staging Worker has a `STAGING_OTP_BYPASS` secret binding. Its value is not exposed by the read-only settings API; verify that it is not `true` except during a specifically controlled test. Production has no such binding.
- **Production media credentials:** Mux token secret bindings exist on the production Worker. Their values were not read. The source-side Mux upload guard remains disabled by default; credentials being present do not constitute approval to activate the integration.
- No D1 rows were written, no migrations were applied, and no Worker settings, secrets, schedules, routes, or deployments were changed. No tests/build/typecheck/lint/CI were run.

Release status: **PRODUCTION MAIN/SCHEMA/WORKER DRIFT — BLOCKING**. Production must remain on its currently deployed version until a separately authorized migration and deployment sequence is defined. Automated verification remains paused.


### Production schema-drift impact map — 2026-12-24

A source-level dependency audit identifies the concrete runtime surfaces affected by the production D1 gaps recorded above. This is a compatibility assessment of current `main`, **not** a claim that the older live production Worker is already executing this source.

| Missing production schema | Current-main dependency | Expected impact if current main is deployed before the matching migration |
|---|---|---|
| `_outbox_dlq.partition_key` from `0021_outbox_dlq_replay.sql` | `runMaintenance()` inserts/selects this column; Admin dead-letter listing selects it; replay copies it back to `_outbox` | The five-minute scheduled maintenance batch can fail at its first DLQ statement; `GET /api/v1/admin/outbox/dead-letters` and `POST /api/v1/admin/outbox/dead-letters/:id/replay` fail. The summary/metrics queries that only count DLQ rows do not select this column. |
| `advertising_events.event_nonce` and `advertising_event_rate_limits` from `0022_advertising_event_integrity.sql` | `AdvertisingService.recordEvent()`, called by `POST /api/v1/advertising/events` | Event recording fails because the rate-limit table and nonce column are absent. The inventory endpoint does not use these objects. |
| `reel_publication_audit` from `0023_reel_publication_audit.sql` | Admin publication transitions with an actor ID insert the audit row; `GET /api/v1/admin/reels/publication-audit` reads it | Publication review transitions and audit reads fail when the missing table is referenced. Other Reels moderation-audit functionality uses a different table and is not the same dependency. |

The source config schedules the general maintenance path every five minutes. Production's current Worker version predates these source changes, so the table above describes the **next-code-release hazard**, not verified current production failures.

**Required release order (not authorization to execute):**
1. Freeze the exact backend commit and enumerate the migration ledger/schema on the intended target immediately before change.
2. Back up and verify the target using the approved recovery procedure.
3. Apply the missing migrations in dependency/file order, accounting for the already-applied `0021_mux_media_assets.sql` filename and preserving all existing migration filenames. Never rename or renumber applied migrations.
4. Verify the four schema objects directly and record the resulting migration ledger.
5. Deploy the matching Worker only after schema compatibility is established; then verify health, scheduled maintenance, Advertising event recording, Reels publication audit, and Admin DLQ read/replay with controlled non-customer test data.
6. Keep Production blocked until the owner explicitly authorizes the coordinated operation. No migration, database write, Worker deployment, or test was performed for this assessment.


### Regression-test coverage review for the schema-dependent paths — 2026-12-24

Read-only inspection of the current test sources found these verification limits; no test command was run:

- Superseded by the 2026-12-24 source update: `apps/backend/src/migrations.test.ts` now explicitly asserts `PRAGMA foreign_key_check`, the partial unique email index, `_outbox_dlq.partition_key`, Advertising nonce/rate-limit schema, and the Reel publication-audit table/index. These assertions are committed but have not been executed while tests/CI remain paused.
- Advertising route tests exercise a successful event and duplicate-token behavior, which indirectly exercises nonce idempotency against the test D1 schema. No explicit rate-limit threshold/boundary test was found in the inspected test file.
- No focused test for the Admin DLQ list/replay endpoints or the Reel publication-audit endpoint/transition write was found in the repository code-search review.
- These are **test-coverage gaps, not proof that the features fail**. Keep CI and tests paused per owner instruction. When validation is explicitly re-enabled, add targeted migration-schema assertions, rate-limit boundary coverage, DLQ replay/legacy-row coverage, and publication-audit success/rejection/authorization coverage before treating these paths as verified.


### Backend authorization and Admin moderation audit — 2026-12-24

Read-only review of the current `main` source identified the following defects and verification gaps. These are source findings; no endpoint, test, build, CI, database, or deployment action was run.

1. **Admin metrics references a table absent from the current schema.** `GET /api/v1/admin/metrics` queries `moderation_cases`, but migration `0013_admin.sql`, the Admin module contract, table-ownership map, and all moderation write/list/review handlers use `moderation_queue`. No migration creating `moderation_cases` was found. The metrics request therefore has a concrete schema mismatch and is expected to return 500 when that query executes. Correct the query to the canonical owned table, then add a regression test when test execution is authorized.
2. **General moderation submission is admin-only.** `POST /api/v1/admin/moderation` uses the Admin role and `admin:moderation:manage` permission, although it writes the caller into `moderation_queue.reporter_id`. The only separately located public report submission route is `POST /api/v1/reels/:id/report`, which is authenticated but does not require a role. The general Admin route is not a customer/artisan reporting endpoint. Do not broaden its permissions blindly: define a user-facing report contract and ownership/abuse controls before adding one.
3. **Architecture guard validator alias handling — rechecked 2026-12-24.** The current `scripts/validate-architecture.ts` uses the TypeScript AST to collect variable initializers and recursively resolve local middleware aliases before checking route guard order. The earlier claim that aliases such as `auth`, `role`, and `permission` are wholly invisible is superseded by this implementation. The validator itself has not been executed in this update, so runtime/static-gate success remains unverified.
4. **Authorization implementation observations.** Auth middleware rechecks account status and reloads role assignments from D1 for every authenticated request. Permission grants are a fixed role-to-permission map; `super_admin` receives wildcard permission. Admin account listing/status/role changes are super-admin guarded, while moderation and operational views require admin role plus moderation permission. This is source inspection only, not runtime security certification.

Priority: fix the metrics table mismatch and validator blind spot before the next backend release; specify user reporting separately. The existing test/CI pause and production schema/deployment restrictions remain in force.


### Route-guard conformance detail — 2026-12-24

A route-by-route source listing confirms the validator blind spot is consequential, not merely theoretical:

- Reels publisher routes pass aliased `auth` and `publisher` middleware but omit `requirePermission`; user interaction routes (like, unlike, view, comment, report and follow/unfollow) pass `auth` but do not pass an explicit role or permission guard.
- Advertising campaign routes pass `auth` and `advertiser` role middleware but omit `requirePermission`. Several protected read/review routes also omit `validateInput` even when their request has no body/query schema.
- The Admin routes inspected use explicit role/permission guards. Public Reels feed/detail/comment reads and Advertising inventory/event endpoints are intentionally unauthenticated and are not counted as protected routes here.

This is a source-level mismatch with Constitution §2's required protected-route chain. The app-level checks inside handlers (such as `activeAccount()`) do not replace the prescribed explicit middleware contract. Before release, normalize protected routes to the agreed auth → role → permission → input-validation sequence, choosing permissions/roles consistent with product semantics, and make the architecture validator resolve aliases and fail closed. Do not apply a blanket role restriction to public reads or public advertising delivery. Tests/CI remain paused; no code was changed.


### Authorization and route-guard remediation — 2026-12-24

Source changes committed on `main`:

1. Admin metrics now reads the canonical `moderation_queue` table instead of the nonexistent `moderation_cases`.
2. Accounts role-permission map now explicitly grants `reels:interact` to customer/artisan/admin, `reels:publish` to artisan/admin, and `advertising:campaign:manage` to customer/artisan/admin; super-admin retains wildcard access.
3. Reels interaction endpoints now require auth → supported role → `reels:interact` → input validation. Publisher operations require auth → publisher role → `reels:publish` → input validation. Admin moderation remains separately guarded.
4. Advertising campaign and creative operations, submission, and owned reports now require auth → advertiser role → `advertising:campaign:manage` → input validation. Admin review remains admin + moderation permission. Public inventory and signed event ingestion remain public.
5. `scripts/validate-architecture.ts` now resolves local const aliases for `requireAuth`, `requireRole`, and `requirePermission` when checking route middleware order, so the existing aliased route style is inspected rather than silently missed.
6. Updated Reels and Advertising module contracts and Constitution permission matrix.

**Validation status:** files were re-fetched from GitHub after updates and route declarations were inspected. Tests, typecheck, lint, architecture validator, build, and CI were not run because the owner's validation pause remains active. No deployment, migration, Cloudflare setting, or secret was changed. These changes must be validated before release.


### Mux route guard completion — 2026-12-24

The two legacy Mux upload/status routes were also brought under the same contract despite remaining disabled by default: both now require publisher role, `reels:publish`, and empty-input validation after authentication. The `MUX_UPLOADS_ENABLED` guard remains unchanged and closed by default; no credentials or feature flags were changed.


### Remaining Backend route and authentication review — 2026-12-24

Read-only review of the remaining Accounts, Catalog, Customers, Artisans, Requests, Quotes, Services, Reviews, Messaging and Notifications route families, their module contracts, shared HTTP middleware, Accounts repository/OTP implementation, and the current migration tail.

**Authorization and ownership controls confirmed in source**
- Accounts self-service endpoints use the Accounts guard, role and permission checks; registration/login/OTP/refresh/logout remain public credential flows with schema validation.
- Customer profile/address routes require the customer role and are scoped by the authenticated user ID. Artisan profile/offering routes require the artisan role and use the authenticated user ID for writes; public artisan discovery is intentionally public and query-validated.
- Catalog management endpoints require admin/super-admin role plus `catalog:manage`; public category/item/search reads remain public.
- Request creation and customer request listing are customer-only and owner-scoped. Open request discovery is artisan-only.
- Quote submission is artisan-only; quote listing and decisions verify that the authenticated customer owns the parent request. Quote decisions use a conditional request-state update and batch the service-order/outbox changes.
- Service reads and status transitions are scoped to the authenticated customer or artisan participant. Transition rules distinguish artisan start, customer completion, and either-party cancellation.
- Review creation requires a completed service owned by the authenticated customer; customer review history is owner-scoped. Public artisan review listing remains intentionally public.
- Messaging conversation creation requires an accepted service order involving the caller; history and send verify participant membership. Message send checks blocks in both directions. Notifications are listed and marked read only for the authenticated owner.
- Shared HTTP middleware applies security headers and an exact-origin CORS allowlist. JSON/query/empty-input validation is used on the inspected route families. The CI workflow remains manual-only with no jobs; it was not triggered.

**No additional confirmed source defect was established in this pass.** Several implementation choices merit future contract-level review, not speculative code changes:
- Messaging, Services and Notifications currently reuse `accounts:read:self` as their permission gate. Role and ownership checks still apply, but dedicated feature permissions would express least privilege more precisely; introducing them should be handled as a deliberate authorization-contract change.
- Blocking prevents message sending in either direction, but does not currently prevent conversation creation/listing or hide prior conversation history. Confirm whether the product contract intends block to mean message-send restriction only or broader conversation isolation before changing behavior.
- Conversation and service route identifiers are bound SQL parameters; several do not have explicit ULID-format validation at the route boundary. This is not an SQL-injection path, but consistent identifier validation can be considered as API hardening.
- Migration filenames include duplicate numeric prefixes (two `0020_*` and two `0021_*` files). The existing names must not be renumbered or changed because migrations have already been applied in live environments. Any future migration tooling must order and track the full filename, not assume the numeric prefix is unique.

**OTP and session source review**
- Production OTP sender is fail-closed when no provider is configured. The fixed `000000` code is returned only for `dev`/`test`, or staging when the explicit `STAGING_OTP_BYPASS=true` binding is present. No secret values were read.
- OTP requests and verification attempts are rate-limited; verification challenges are single-use, expire, and lock after repeated failures. Login attempt reservation checks IP and account ceilings atomically before password verification.
- Refresh tokens are stored as hashes and rotated through a conditional D1 batch; current account status and roles are reloaded on authenticated requests.
- The preconfigured owner bootstrap remains hard-coded to the existing owner identity in the repository. It was not modified; changing owner identity or bootstrap policy requires explicit owner direction and a reviewed security migration.

**Migration and operational notes**
- The current migration tail contains both placeholder `0020_reel_publication_audit.sql` and functional `0023_reel_publication_audit.sql`; the placeholder intentionally contains no DDL. Both `0021_*` migrations are distinct: Mux media schema and Outbox DLQ replay schema. Do not confuse them, rename them, or reapply an already-applied migration.
- Migration SQL was inspected but not executed. The previously documented live D1 drift and source/schema release hazard remain authoritative.
- No source code, migration, database, Cloudflare configuration, secret, workflow, or deployment was changed. No tests, typecheck, lint, architecture validator, build, CI, browser checks or runtime requests were run.
- Status: **SOURCE REVIEW COMPLETE / NOT FUNCTIONALLY VERIFIED**. Continue with read-only review until the owner explicitly lifts the applicable test, CI or release hold.


### Database ownership-map completion and Admin boundary audit — 2026-12-24

- Compared every table created by the checked-in migration chain with `scripts/table-ownership.json`. The map previously omitted eight migrated tables: `owner_bootstrap_lock`, `owner_bootstrap_audit`, `media_assets`, `reel_publication_audit`, `advertising_campaigns`, `advertising_creatives`, `advertising_events`, and `advertising_event_rate_limits`.
- Added all eight to the ownership map: owner bootstrap tables → Accounts; media assets and Reel publication audit → Reels; campaign/creative/event/rate-limit tables → Advertising. Re-fetched the map after commit to confirm persistence.
- This closes a static-architecture blind spot: the validator's table-ownership scan can now recognize cross-module SQL touching Advertising tables and the newly tracked Reels/Accounts tables.
- **Confirmed remaining architecture violation:** `apps/backend/src/modules/admin/admin.routes.ts` directly reads/writes Accounts-owned `users` and `user_roles`, reads Advertising-owned `advertising_campaigns`, and reads Reels-owned `reels`. This contradicts Constitution §2's public-API/module-ownership rule. The Admin module contract now records this as an unresolved conformance gap. Remediation requires explicit public query/command APIs in Accounts, Advertising and Reels; account mutations must preserve atomicity and Admin audit ownership. Do not silently treat Admin's operational role as an exception.
- Reels module documentation was reconciled with current `main`: it now lists `media_assets` and `reel_publication_audit`, clarifies that Mux schema/source presence does not mean uploads are enabled, and distinguishes historical feature-branch CI from current-main validation.
- Advertising module documentation now explicitly lists its four owned tables. Admin module documentation records the direct cross-module SQL gap and the required API-boundary direction.
- Source-only review; no code runtime behavior, migrations, database, Cloudflare configuration, secrets, workflows or deployments changed. No tests, typecheck, lint, architecture validator, build or CI were run under the active hold.
- Status: **OWNERSHIP MAP UPDATED / ADMIN MODULE BOUNDARY NONCONFORMANT / NOT FUNCTIONALLY VERIFIED**.



### Admin cross-module SQL remediation — 2026-12-24

- Refactored Admin's cross-domain queries and account commands behind owning public module APIs: Accounts now exposes admin account listing/metrics and prepared role/status command statements; Advertising and Reels expose their own metrics queries.
- Admin still composes account-owned statements with its own `admin_actions_log` statement in one D1 batch, preserving atomic state-change + audit + Outbox behavior without issuing SQL against Accounts-owned tables.
- Added `prepareOutboxReplay` to `shared/events`; Admin now loads the DLQ record and delegates the `_outbox` insert statement to the shared Outbox owner, then atomically deletes the DLQ row and writes the Admin audit entry. Admin no longer contains a direct `_outbox` insert.
- Re-fetched the changed source files from `main`; static inspection confirms `admin.routes.ts` no longer references Accounts-owned `users/user_roles`, Advertising-owned `advertising_campaigns`, or Reels-owned `reels`, and no longer contains `INSERT INTO _outbox`.
- Updated Accounts and Admin module contracts to describe the public APIs and ownership boundaries.
- No tests, typecheck, lint, architecture validator, build or CI were run under the active hold. No migration, database, Cloudflare resource, secret, or deployment was changed.
- Status: **SOURCE REFACTORED / NOT AUTOMATED-VALIDATED**. The next safe source-only task is to inspect all other module files for cross-module SQL and direct shared Outbox inserts, then reconcile the remaining contracts.

### Follow-up transactional and moderation hardening — 2026-12-24

- Accounts role-change prepared statements were hardened for active, phone-verified accounts that currently have zero role rows: each requested role insert now rechecks the account invariant and super-admin exclusion rather than relying on the previous DELETE row count. Role changes, Accounts Outbox event, and Admin audit remain composed in one D1 batch.
- Admin moderation decisions now allow transitions only while a case is `pending` or `reviewing`; resolved/dismissed cases are terminal. Repeating the current status is idempotent. The update is conditional on the previously read status, and the Admin audit plus Outbox event are conditional on the successful state change, preventing concurrent decisions from overwriting one another or emitting false events.
- Customer address updates now clear other defaults only while the target address still exists, append `Customers.AddressUpdated` only when the target update succeeds, and return the actual update result. A concurrent delete can no longer create a ghost update event or clear another default address.
- Compared the complete 25-file migration chain with `scripts/table-ownership.json`: all 46 created/altered application tables are now represented in the ownership map, including the newly added Accounts, Reels and Advertising mappings. No migration was edited or executed.
- Re-fetched changed source files from `main` and statically inspected the relevant statements. Tests, typecheck, lint, architecture validator, build and CI remain paused and were not run. No D1/Cloudflare write, secret change or deployment occurred.
- Status: **SOURCE HARDENING COMPLETE FOR THIS PASS / NOT AUTOMATED-VALIDATED**.

### Load-test environment OTP isolation defect — 2026-12-24

- `apps/backend/wrangler.toml` sets the remote `[env.loadtest.vars] APP_ENV = "test"`. `createOtpSender()` treats both `dev` and `test` as deterministic-development environments and returns the fixed `000000` OTP in registration/request flows. The load-test Worker is configured for a public `workers.dev` URL in `.github/workflows/loadtest-environment.yml`; therefore any deployment of that environment exposes the fixed OTP bypass, despite its isolated D1 database. Isolation of D1 does not make deterministic public OTP safe.
- The same workflow uses the staging JWT secret as `AMAL_JWT_SECRET` for the load-test Worker, weakening environment-secret separation. Do not read or print the secret value.
- **No fix was applied in this pass.** The load-test workflow has a push trigger whose path filters include `apps/backend/wrangler.toml`, `apps/backend/src/modules/accounts/services/**`, and `apps/backend/src/modules/accounts/repositories/**`; editing the relevant OTP/config paths on `main` can automatically run a workflow that applies remote D1 migrations and deploys the load-test Worker. That is outside the current no-deploy/no-migration authorization.
- Required safe remediation in an explicitly authorized release window: first prevent unintended push-triggered deployment or obtain explicit deployment approval; then give the remote environment a distinct `APP_ENV=loadtest` (never `test`), restrict deterministic OTP to local development and isolated automated tests only, use a dedicated load-test JWT secret, and verify the deployed configuration without exposing secret values. Keep production/staging secrets separate.
- Status: **CONFIRMED SOURCE/WORKFLOW CONFIGURATION RISK / REMEDIATION BLOCKED BY AUTO-DEPLOY GATE**. Do not claim the live Worker currently exposes this unless its deployed version/configuration is separately verified.
### Automatic workflow incident from source pushes — 2026-12-24 (supersedes any blanket statement that no workflow ran)

- During this pass, source changes under `apps/**` and `apps/backend/src/modules/accounts/repositories/**` matched existing push path filters. This unintentionally started automated GitHub Actions despite the owner's hold. This was an execution-control mistake; no further changes will be made under workflow-triggering paths until the triggers are safely gated with explicit authorization.
- **Remote Load Test D1:** workflow runs #33 (`51627337429`) and #34 (`51627711420`) attempted `0023_reel_publication_audit.sql` on `amal-loadtest-2026` (`279051cc-e08b-4bc3-8107-156fa5ee103e`). Both failed with `table reel_publication_audit already exists`. The Worker deployment and verification steps were skipped in both runs. The observed ledger/schema mismatch is: Wrangler lists migration 0023 as pending while its table already exists; origin of the table is UNKNOWN. No successful migration application or Worker deployment is evidenced by these runs.
- **Staging backup/restore drill:** runs #462–#480 included failures/cancellations. The inspected failed runs stopped at `pnpm typecheck`; backup creation and all restore steps were skipped. No staging backup/export or disposable D1 restore was performed by these failed runs.
- **Staging Pages preview:** run #385 (`51627456735`) failed while building the six apps; the verification and Pages deployment steps were skipped. No staging preview deployment is evidenced by this run.
- **Local transaction lifecycle:** runs #110 (`51627096742`) and #125 (`51627880173`) applied migrations only to ephemeral local D1, then failed while starting the local Worker. The load test step was skipped. Worker startup error: `emptyInputSchema is not defined` in `registerAdvertisingRoutes` (`apps/backend/src/modules/advertising/advertising.routes.ts`). No remote D1 was targeted by these local runs.
- **Observed typecheck/build failures:** shared UI lacks a React declaration (`TS7016`) and its ErrorBoundary reports missing `props` (`TS2339`/JSX incompatibility); Advertising routes reference `emptyInputSchema` without importing it (`TS2304`); Artisan App has a `const` declaration outside a block (`TS1156`) and nullability errors. These are workflow-reported source failures, not checks manually initiated in this pass.
- **Workflow-trigger implication:** `staging-restore-drill.yml` pushes on broad `apps/**`/`shared/**` paths and runs typecheck before any backup; `local-transaction-load-test.yml` pushes on `apps/backend/src/**`; `loadtest-environment.yml` pushes on Accounts service/repository paths and `wrangler.toml`, and attempts remote migrations before deployment. Do not commit more changes under these paths until the owner authorizes and the automatic triggers are safely gated.
- This record does not establish the state of the currently deployed Load Test Worker; its deployed version/configuration was not checked. No successful Worker deployment or Pages deployment occurred in the inspected runs. The remote migration attempts failed; do not claim that a migration succeeded.
- **Status:** AUTOMATIC WORKFLOWS WERE TRIGGERED UNINTENTIONALLY; remote migration attempt failed before deploy; staging restore/build workflows failed before their destructive/deploy steps; local worker test failed before k6. Owner approval is required before further code/config changes that can trigger these workflows.

### Follow-up source and workflow reconciliation — 2026-12-24

- Re-fetched the current `main` workflow definitions for staging restore drill, local transaction load test, load-test environment, staging Pages preview, production integration smoke, and staging load tests. Each currently declares `workflow_dispatch` only; the older push-trigger/path-filter incident notes above are historical records and must not be read as the current trigger configuration. No workflow was dispatched.
- Re-inspected the Reels publication call chain. `ReelsService.transitionPublication()` returns `Promise<void>` and throws `ConflictError` or `NotFoundError` when the repository's conditional update fails. The earlier handoff allegation that route handlers ignored a boolean result was false and is superseded by the correction in `SESSION_HANDOFF.md`. No boolean-check patch is appropriate.
- The Reels submit route performs two separate guarded transitions (`draft → processing → pending_review`). If the second transition fails, the client receives an error and the Reel remains in `processing`; a subsequent submit can resume the second transition. This is a recoverable intermediate state, not evidence that the route reports success after a failed transition.
- Static review of Services, Quotes, Admin account changes, and Reels interactions confirmed the inspected state changes use conditional SQL updates and gate their associated outbox/audit writes on the preceding mutation. No additional source defect was established in these paths during this pass.
- No source code, workflows, migrations, D1/Cloudflare resources, secrets, or deployments were changed. No tests, typecheck, lint, architecture validator, build, or CI were run. The documented production D1 schema drift and unverified runtime/deployment parity remain release blockers.


## Staging preview navigation correction — 2026-12-24

- Source baseline before this correction: `b04af12e9f9895b800039e0d6bce3c78ee4068e9` on `main`.
- `.github/workflows/deploy-staging-pages.yml` now supplies explicit staging URLs for all five independent applications to Core, and a staging Core URL to the Reels and Advertising builds.
- Reels and Advertising now resolve their Core navigation link from `VITE_CORE_APP_URL`, with localhost fallback in development and the existing production Core URL as the production fallback.
- The staging Pages workflow checks that the staging Core backlink is embedded in the Reels and Advertising bundles and that all five staging app destinations are embedded in the Core bundle. It remains `workflow_dispatch` only.
- Exact source re-fetch on `main` confirmed the three changes. **IMPLEMENTED / NOT RUNTIME-VERIFIED**: no build, workflow dispatch, Pages deployment, tests, or browser check was run. Production was not touched.


## Route identifier validation hardening — 2026-12-24

- Source baseline: `fe28826df14c7c85eace42b72988b514b7bf66a3` on `main`.
- Added a shared `requireUlidParam` boundary validator in `apps/backend/src/http.ts` and applied it to conversation IDs, service IDs, public review artisan IDs, quote request/quote IDs, and Reels media-upload status IDs.
- The validator accepts the repository's canonical 26-character Crockford ULID alphabet and returns the existing structured `ValidationError` response for malformed path identifiers. SQL ownership checks and parameterized queries remain unchanged.
- Re-fetched all six affected files from `main`; confirmed the targeted routes now use the shared validator and no longer read their path IDs directly. **IMPLEMENTED / SOURCE-VERIFIED / NOT AUTOMATED-VALIDATED**.
- No tests, typecheck, lint, architecture validator, build, CI, migration, D1 write, Cloudflare mutation, secret operation, or deployment was run. Production and Staging were not touched.


## Backend route ULID validation consolidation — 2026-12-24

- Added shared `requireUlidParam(context, field)` in `apps/backend/src/http.ts` and replaced duplicated route-ID regex implementations across Accounts, Admin, Artisans, Catalog, Customers, Advertising, Reels, plus the remaining raw ID path reads in Messaging, Notifications, Services, Reviews, Quotes and Reels Mux.
- The shared validator preserves the established structured `ValidationError` shape and the same canonical 26-character Crockford ULID alphabet. Catalog slugs retain their dedicated schema validation; Reels follow publisher type/ID retain their existing explicit validation and error behavior.
- Re-fetched all 14 Backend route files from GitHub. No unvalidated raw route-ID reads remain in those files.
- **Status:** SOURCE-IMPLEMENTED / SOURCE-VERIFIED / NOT AUTOMATED-VALIDATED. Tests, typecheck, lint, architecture checks, build, CI, D1 changes, migrations, Cloudflare mutations, secrets and deployment were not run.


## Automated validation resumed and passed — 2026-12-24

- **Owner authorization:** the owner explicitly resumed automated validation and authorized the previously paused checks and source fixes. This does not authorize production deployment, remote D1 migrations/writes, paid provisioning, secret rotation or irreversible actions.
- **Verified source baseline:** `41e81fe16ad2a8264131270b6322064b84c87500` on `main`.
- **CI evidence:** GitHub Actions run `51652387905`, completed successfully at 2026-12-24 19:26:25 UTC.
- **Passed gates:** locked dependency installation; TypeScript typecheck; lint; D1 backup-encryption self-test; durable-context validation; commercial-release-gate validation; architecture validation; unit/integration tests with coverage; Playwright E2E; all-workspace builds; and six-app PWA output verification.
- **Test counts:** Admin 18, Artisan 15, Customer 23 and Backend 90 tests passed (146 unit/integration tests); Playwright E2E passed 14/14.
- **PWA evidence:** all six apps (Core, Customer, Artisan, Reels, Advertising, Admin) passed manifest, icon, service-worker safety and registration-loader checks. Registration is injected through the generated `/pwa-register.js` loader; the verifier now checks the loader rather than expecting inline registration code in `index.html`.
- **Source corrections in this validation batch:** resilient empty/partial API payload handling in Customer/Admin dashboards; DB-role-aligned route fixtures and owner-login regression coverage; quote-decision concurrent idempotency replay; blocked-message atomicity regression coverage; Reels/Mux route integration coverage; ULID `Idempotency-Key` generation for browser mutation requests; completed Customer/Artisan E2E API mocks and selectors; realistic per-app frontend coverage thresholds; and the PWA registration-loader verifier correction.
- **No remote mutation:** Wrangler steps were dry-run builds only. No D1 migration was applied, no remote D1 data was written, no Worker or Pages deployment occurred, no paid service was activated, and no secret was changed.
- **Remaining release/governance gaps:** branch protection and required status checks on `main` remain unverified/disabled per the last live repository inspection; production/staging schema parity and runtime behavior remain unverified; PWA real-device update/rollback acceptance remains open; provider-dependent SMS/email/media/payment and unapproved business policies remain deferred.
- **Next:** continue the remaining non-provider-dependent roadmap work. Keep production deployment, remote migrations, paid services and irreversible operations behind their explicit release approvals.


## Customer artisan profiles and direct messaging — 2026-12-25

- Customer discovery cards now open a public artisan profile with biography, commune, experience, active offerings and prices; a visible action opens the same profile.
- The customer can start a request-independent conversation with an approved, active artisan who has an active offering. Existing request-linked conversations remain unchanged.
- Migration `0032_direct_artisan_conversations.sql` adds a partial unique index for one direct thread per customer/artisan pair. Both participant inboxes render direct threads without assuming a request ID.
- Direct creation rejects self-messaging and blocked pairs; message sending retains the existing atomic bidirectional block enforcement. ConversationCreated continues to follow the explicit notification recipient contract.
- Source changes committed to `main`; migration has not been applied to production. No tests, build, CI, browser validation or deployment were run.


### Artisan portfolio interactions — source implementation

- Added additive migration `0036_artisan_portfolio_interactions.sql` for portfolio items, likes, comments and moderation audit; seeded the supplied 15 images and one video for `directory-310-001`.
- Added public portfolio reads, idempotent likes, comments with consecutive-duplicate prevention, owner-only comment deletion, artisan hide/reorder/soft-delete controls, and admin hide/restore/delete moderation with audit history.
- Added customer profile UI for gallery interactions, artisan dashboard controls for existing items, and admin moderation queue UI.
- Dynamic uploads/replacements are intentionally not enabled: no storage provider or media lifecycle has been approved. Do not apply migration 0036 to production without explicit approval.


## Acquisition-readiness work — 2026-12-28

- Added bilingual root README with the current seven public surfaces, local commands, architecture, environment guidance, explicit release gates and handover documentation map.
- Added evidence-based UAT plan, buyer demo storyboard/capture checklist, acquisition evidence checklist, custom-domain runbook, Algeria privacy/e-commerce legal review checklist, and optional Jobs & Recruitment product brief.
- Added a media lifecycle decision note clarifying that the requested source/design work is authorized, but no provider/bucket/video service has been selected or activated. Existing Mux endpoints remain fail-closed. A complete production media lifecycle is **not yet implemented**.
- Cloudflare check on 2026-12-28 found no custom domains attached to the seven AMAL Pages projects and no DNS zones in the connected account. Custom domain remains blocked pending a domain owned/controlled by the project owner.
- Jobs & Recruitment remains an optional product brief only; no Jobs backend module, schema, API or UI is claimed as implemented.
- UAT and demo artifacts are plans/storyboards only. No real-user acceptance session, screenshot set or demo recording is claimed as completed.
- Legal artifact is a counsel checklist, not legal advice or a compliance sign-off. Algerian counsel must verify the current consolidated laws, ANPDP requirements, processing register, international transfers, notices and retention.
- All changes are on branch `feat/acquisition-readiness-2026-12`; no production database, Worker, Pages deployment, provider activation, secret, paid service, DNS record or custom domain was changed.
- **Status:** DOCUMENTATION AND HANDOVER PREPARATION ADDED / MEDIA PIPELINE, LIVE UAT, VIDEO DEMO, LEGAL SIGN-OFF, CUSTOM DOMAIN AND JOBS IMPLEMENTATION NOT COMPLETE.


## Verified staging deployment — 2026-12-28

This section supersedes earlier statements in this ledger that Staging had not been deployed or that automated validation remained paused.

- Authentication and staging-readiness implementation merged to `main` in PR #107 (application code baseline `b5fc5aeb01b55b9696edfe74da437e786023cc6d`). The follow-up Pages skip guard merged in PR #110; current main at this reconciliation is `72f13a495606a4b90497b0e1e108ed585493ab7f`.
- PR validation on the application code commit passed dependency audit, TypeScript, lint, architecture validation, backup-script checks, unit/integration tests, Playwright E2E, all-workspace builds, PWA checks and CodeQL.
- Staging backend workflow run `52410330526` succeeded. It backed up the existing staging D1 database, confirmed the main backend had no pending migrations, applied Community migration `0001_community.sql`, deployed both Workers and passed health/auth smoke tests.
- Staging Pages workflow run `52410502521` succeeded. All seven preview applications were deployed and returned successful HTTP responses:
  - Core: https://staging.amal-core.pages.dev
  - Customer: https://staging.amal-customer.pages.dev
  - Artisan: https://staging.amal-artisan.pages.dev
  - Reels: https://staging.amal-reels.pages.dev
  - Advertising: https://staging.amal-advertising.pages.dev
  - Admin: https://staging.amal-admin.pages.dev
  - Community: https://staging.amal-community.pages.dev
- Staging APIs: `https://amal-backend-staging.wissal-algeria.workers.dev` and `https://amal-community-backend-staging.wissal-algeria.workers.dev`.
- The new isolated D1 database `amal-community-staging` (UUID `aca1f1f3-0f7e-4e94-a238-c92720be80ae`) was created and its Community migration applied. Main staging D1 backup artifact was encrypted and uploaded.
- Worker health checks, invalid-Firebase-token rejection, Community-to-main-auth delegation, Core/Community CORS preflights, Firebase Email/Password provider preflight from the staging Core origin, and all seven Pages preview URL checks passed.
- Firebase preflight used a deliberately nonexistent account and did not create a user. Playwright authentication tests use mocked Firebase responses. **A real sign-in with an owner account and real email verification/reset flow remain to be manually accepted; they are not claimed as end-to-end production proof.**
- No production Worker/Pages deployment, production D1 migration/write, production secret change, DNS change, paid provider activation or production data modification occurred.
- Git branch cleanup preserved branch names. The temporary `staging-deploy` branch and merged/legacy feature branches were emptied after verification; active pull-request head branches were left intact. The existing `staging` branch remains empty. The Pages preview branch alias `staging` remains deployed independently of the emptied Git branch.

### Remaining acceptance gates

Real-account sign-in and email verification/reset, human UAT on supported phones and weak connections, real-device PWA update/rollback acceptance, demo recording, legal counsel sign-off, complete media lifecycle/provider approval, custom domain ownership and optional Jobs & Recruitment remain open. The successful staging deployment does not close these gates.


## Source-quality continuation — 2026-12-31

- Source implementation baseline before documentation reconciliation: dac0ae97f74dbb83a08075a9f0c9bb68ae14bc1d. The latest handoff update commit is recorded in SESSION_HANDOFF.md.
- Source-only refactors: Accounts refresh-cookie extraction; SupportCenter controller/presentation split; Core sponsored display extraction.
- Added direct lifecycle tests for customer dashboard lifecycle and support center async/error handling.
- Static inventory: 38/38 Hooks have corresponding direct test files. This is file-presence evidence only.
- The 52 source/script candidates at or above 6,500 bytes were line-count reviewed; no candidate exceeded 300 lines after the refactors. Hook files are below 250 lines; the largest observed hook is useCustomerDashboard.tsx at 249 lines. The component files brought into scope are below 200 lines after splitting.
- No tests, typecheck, lint, architecture validation, build, E2E or CI were run, per owner instruction. Source state is IMPLEMENTED — NOT VERIFIED.
- No environment, database, secret, provider, or deployment changes were made.


## Quality continuation — 2026-12-31 (source only)

- Added shared `runAction` lifecycle to Admin account status/role/dead-letter mutations and Admin catalog create/toggle mutations. Lifecycle guards retain mounted + generation checks; API paths and payloads are unchanged.
- Updated the related hook tests to exercise the real shared action runner and stale-session error type. Tests were not run.
- **Architecture conflict:** `CONSTITUTION.md` §5.2 specifies no Cookies in MVP, while current frontend/backend source uses an HttpOnly refresh cookie. This was not silently resolved; it needs an approved ADR/constitution decision before auth work can be called closed.
- No tests, typecheck, lint, architecture validation, build, E2E or CI were run. State remains IMPLEMENTED — NOT VERIFIED.


## Admin mutation lifecycle consolidation — 2026-12-31

- Adopted shared `runAction` in five admin hooks: accounts, catalog, advertising, artisan management, and content moderation.
- Preserved mounted/generation guards and the existing API paths/payloads/confirmation prompts. Partial-list loading remains explicit because its partial-failure semantics differ from mutations.
- Updated the five corresponding test modules to use the real shared runner while retaining API mocks. No tests were run.
- **Architecture conflict:** `CONSTITUTION.md` §5.2 specifies no Cookies in MVP, while current frontend/backend source uses an HttpOnly refresh cookie. This was not silently resolved; it needs an approved ADR/constitution decision before auth work can be called closed.
- Current source baseline before this documentation update: 8f640b6fd7c7f8b32e618dbe1717d426827f7b1b. Status: IMPLEMENTED — NOT VERIFIED.

## Unified frontend architecture reconciliation — 2027-01-01

- User-approved decision D-017 and Constitution v6.21 supersede the former independently deployed frontend architecture: Core, Customer, Artisan, Reels, Advertising, Admin, Community and Organization are now one Unified SPA with same-origin internal navigation and shared session.
- The existing `apps/amal` entry loads workspace source packages lazily; domain ownership, server-side authorization, tests and backend/API contracts remain separate. Legacy frontend packages are retained for source reuse and rollback until parity is proven.
- Fixed `.github/workflows/deploy-community.yml` so its manually gated Community Worker deployment no longer builds or deploys the legacy Community/Core Pages applications, which could overwrite the unified SPA. It now verifies only the Community Worker after its existing backup, restore-drill and migration steps.
- Added an architecture-validator regression guard in `scripts/validate-architecture-frontend.ts` preventing the Community Worker workflow from deploying Pages or rebuilding Core.
- Source changes: `ed0e627bcfee19189beb4ce9dafa4a5d44af0a02`, `aaf51309ed953354cbec3daa362704f8bd4508df`; Constitution update `10bcdd5933c71972fc067723519fed7bc1bc14cd`; D-017 record `c03fa4a46ff63c8cc2d0b57855a3e61ae3146608`.
- Automated validation and Staging deployment for these latest commits are pending; no Production deployment, Production D1 mutation, secret operation or paid-provider activation was performed.
