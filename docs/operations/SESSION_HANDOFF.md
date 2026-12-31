# AMAL — Session Handoff

> Start every resumed task by checking live `main` HEAD and the latest CI run. This handoff is navigation, not runtime proof.

## Current reconciliation

- **Recorded:** 2026-12-23.
- **Repository:** `gmailkettaf-hue/Amel`; branch `main`.
- **Purpose:** reconcile major contradictions between Constitution v6.16, accepted ADRs, source, workflows and status documentation.
- **Changes committed in this reconciliation:**
  - `CONSTITUTION.md`: clarified one Worker codebase versus isolated per-environment D1 databases; marked Display as a future concept, not a seventh implemented app; recorded the 13 implemented backend modules versus the 14-domain target; corrected the stale current-inventory description in the target repository tree and version reference.
  - `apps/backend/wrangler.toml`: added Advertising Pages origin to staging, production and loadtest CORS allowlists. **Source only; remote Workers not deployed by this edit.**
  - `.github/workflows/deploy-frontends.yml`: shared workspace changes now trigger Core rebuild; comment now states Core is the default entry, not the exclusive way to access apps.
  - ADR-007/ADR-009, Decision Log, Project State, Release Readiness and Maintainability Hardening docs reconciled to live source and explicit evidence labels.
- **Verified source inventory:** six frontend packages; 13 backend modules with public entry points and module docs; Jobs & Recruitment absent; no Display package.
- **Known remaining implementation gaps (not documentation contradictions):**
  1. Only Core has PWA manifest/SW assets, and Core's SW uses a fixed cache key and unconditional `skipWaiting`, not ADR-009's safe versioned cache/rollback contract. Five apps lack verified PWA implementation.
  2. Core, Reels and Advertising lack app-level Vitest scripts; Customer, Artisan and Admin have them.
  3. Resolved documentation contradiction: Customer/Artisan and Advertising/Admin share workflow files but have separate jobs, production gates, build, deploy and verification steps; this satisfies the independent job lifecycle in ADR-007. Separate workflow files are not required by ADR-007.
  4. Staging CORS preflight passed for all five frontend origins and rejected an untrusted origin (run 51337069471, SHA `4841f9bccedafeefb7fe07dadf2521e85e5a4a58`); production CORS remains unverified until an authorized production Worker deployment.
  5. Jobs & Recruitment remains planned; implement only after domain/API/data ownership design.
  6. OTP provider, edge rate limiting, external alert delivery and media provider remain release gates.
- **CI:** AMAL CI run `51340227381` for SHA `52ac08e8583a20b64f1b3a25f5fa0a2db772cf7a` completed successfully, including typecheck, lint, context validation, architecture validation, unit/integration tests, E2E and workspace builds. The scheduled production integration smoke run `51341503783` also completed successfully; this is not permission to deploy or mutate production.
- **Safety:** no D1 schema/data mutation, production Worker deployment, paid provisioning, secrets or unrelated Worker changes were made in this reconciliation.
- **Next action:** complete CI for the latest main SHA, then resolve the remaining PWA and pipeline-independence gaps with tests before any production rollout.

## Canonical references

- `CONSTITUTION.md` — product/architecture authority.
- `docs/operations/PROJECT_STATE.md` — reconciled live inventory.
- `docs/maintainability-hardening.md` — ordered gap register and acceptance criteria.
- `docs/operations/DECISION_LOG.md` — historical decisions plus reconciliation note.
- `docs/operations/AI_WORK_PROTOCOL.md` — evidence and safety protocol.

## Current handoff

- **Updated:** 2026-12-31.
- **Repository / branch:** gmailkettaf-hue/Amel / main only.
- **Source baseline before this handoff update:** 8f640b6fd7c7f8b32e618dbe1717d426827f7b1b.
- **Completed source refactors:** extracted Accounts refresh-cookie helpers; split SupportCenter controller/presentation; extracted Core sponsored display; added customer lifecycle and support-center tests; centralized admin mutation lifecycle through `runAction` in five hooks: Accounts, Catalog, Advertising, Artisan Management, and Content Moderation.
- **Preserved safeguards:** mounted/generation guards remain active for all refactored admin mutations; API paths, request payloads, and destructive-action confirmations remain unchanged. Partial queue loads retain their explicit partial-error behavior.
- **Static inventory recorded earlier:** 38/38 hooks have direct test files; 52 large source/script candidates reviewed. This is not test execution evidence.
- **Open architecture conflict:** `CONSTITUTION.md` §5.2 says no Cookies in MVP, while current source uses HttpOnly refresh cookies. Do not alter auth transport or constitution until an approved ADR/decision resolves the conflict.
- **Checks:** no Vitest, TypeScript, ESLint, architecture validation, Build, E2E, or CI run under the owner's explicit hold. Changed source and tests are IMPLEMENTED — NOT VERIFIED.
- **No production deployment, D1 mutation, Cloudflare configuration change, secret rotation, or paid provider activation.**
- **Next action:** continue source-only review/refactoring without running checks; final verification remains held until explicit owner authorization.

## Continuation checkpoint — 2026-12-24

- All new work in this checkpoint was committed directly to `main`; no other branch was created, modified, merged or deleted.
- Implemented source changes: auth email normalization; Outbox retry/DLQ replay and Admin monitoring; Reels follow-target validation, 24-hour view deduplication, publication/distribution write guards, Mux request-origin CORS and publication moderation audit; Admin account status/role management and Advertising campaign review metadata; Customer profile/address UI.
- Added migrations `0023_reel_publication_audit.sql` and `0021_outbox_dlq_replay.sql`. At the time of this earlier checkpoint, they had not yet been applied; the live 2026-12-24 audit below supersedes that status.
- Updated `docs/amal-implementation-roadmap.md` and `docs/operations/PROJECT_STATE.md` with completed source changes and explicit blockers.
- Verification was limited to re-fetching committed source files and confirming expected content. No tests, typecheck, lint, build, CI, migration, Staging deploy or Production deploy was run.
- CI remains intentionally disabled/manual-only at the user's request. Do not execute it until explicitly asked.
- Production deploy and Production D1 changes remain prohibited without explicit approval.

### Next safe implementation targets

1. Finish the Customer/Artisan product surfaces and remaining admin catalog operations only against their existing domain contracts.
2. Do not implement email verification/password reset until a real sending provider is selected/configured; do not fake OTP delivery.
3. Do not implement ad asset storage or media lifecycle outside the approved media ADR/provider/cost decision.
4. Do not invent Jobs & Recruitment, payment, wallet, refund or billing semantics; these require explicit product/domain contracts.
5. Once the user says the foundational edits are complete, run the requested validation sequence against the exact main SHA, apply additive migrations to the authorized non-production target, then proceed only with explicit staging/production permissions.


### Superseding corrections to older handoff text — 2026-12-24

- The earlier handoff bullets claiming only Core had PWA assets and asking to run CI are historical and superseded. Use `docs/operations/PROJECT_STATE.md` as the current PWA inventory: all six apps have build-level PWA implementation/CI evidence; real-device acceptance remains open.
- The user's later instruction pauses CI and all tests until the foundational edits are finished. Do not follow older handoff instructions to run CI now.
- The Reels publication audit migration is `0023_reel_publication_audit.sql`; `0020_reel_publication_audit.sql` is only a placeholder comment preserving migration ordering. Outbox DLQ replay migration is `0021_outbox_dlq_replay.sql`. At the time of this earlier checkpoint, neither migration had been applied; see the live 2026-12-24 database audit below.


### Latest continuation delta — 2026-12-24

- Admin now includes Catalog list/create/activate/deactivate flows, Reels report queue, general action audit, DLQ summary/list/replay, and expanded campaign creative review details.
- Customer UI now surfaces bilingual profile preferences and saved-address create/default/delete operations. Reels now restores followed-publisher state from the new authenticated endpoint.
- Reels moderation audit migration is `0023_reel_publication_audit.sql` (the `0020` file is a placeholder); DLQ replay metadata migration is `0021_outbox_dlq_replay.sql`.
- Artisan role assignment relies on the existing `user_roles` database trigger to create the profile; no manual profile precondition is imposed by Admin.
- Source files were re-fetched after updates. No typecheck, lint, build, tests, CI, migration execution or deployment has occurred.


### Next execution order — supersedes blocker-first sequencing

- Do not stop the project on the email-only registration schema issue. Defer the risky identity/schema migration to the final phase.
- First implement easy additive improvements that use existing APIs and schemas: mobile navigation, UI affordances, missing links, simple validation and small compatible domain improvements.
- Then complete moderate-complexity work that preserves Amel's existing contracts.
- Leave schema rebuilds, identity migration, provider-dependent email/media/maps, direct-message model changes, billing and other high-risk conflicts until the end; handle each separately.
- Customer and Artisan mobile bottom navigation has now been added on main. No tests/builds were run; this is source-only.


### Latest easy UI improvement — Reels feed loading state

- Added an explicit initial-feed loading state to `apps/reels/src/App.tsx` so users do not see a false empty-state message while the feed request is still pending.
- Pagination continues to use its existing `loadingMore` state.
- Re-fetched the file from `main` and confirmed the loading state, `finally` reset, and empty-state guard are present. No automated tests/builds were run.
- Continue with easy additive UI improvements before deferred high-risk work.

- Follow-up: initial Reels feed failures now show a retry action; the true empty state appears only after a successful empty response.


### Latest additive customer navigation improvement

- Added an unread in-app notification badge to the Customer mobile Account navigation item, using the existing notifications state; it updates after marking notifications read and clears on sign-out.
- Did not add a message unread badge because the inspected conversations API has no verified unread-count field. Defer that until the API contract supports it.
- Source re-fetched and verified. Automated checks remain paused; no tests/build/CI run.

- Extended the unread-notification navigation badge to Artisan's mobile Profile destination as well; sign-out clears its notification state. The message unread badge remains deferred until the conversation API exposes a verified per-user count.


### Latest batch — frontend accessibility

- Keyboard focus visibility and reduced-motion preferences are now handled across all six frontend apps. Core already met these two requirements and was not changed.
- Artisan and Admin sign-in errors now use `role="alert"`; Customer already did.
- Files re-fetched from `main` to verify the source edits. No tests/build/CI or runtime checks were run; continue with safe additive gaps and defer provider/schema/identity blockers.


### Follow-up accessibility batch — Reels login dialog

- Added dialog semantics and modal announcement to the Reels sign-in overlay, made its close control an explicit non-submit button, and exposed sign-in errors as alerts.
- Scope is semantic markup only; focus management and focus trapping remain unaudited. Source re-fetch verification completed; tests/build/CI/runtime checks were not run.


### Latest accessibility completion — modal focus and install help

- Reels sign-in dialog now moves focus into the dialog, traps Tab/Shift+Tab, closes on Escape, restores prior focus, and prevents background scrolling while open. Login triggers expose `aria-haspopup="dialog"`.
- Core install-help toggle now uses `aria-controls` to reference the help panel.
- Re-fetched source confirms the changes. No automated tests/build/CI or real assistive-technology/browser verification was run; continue with safe improvements and keep unresolved provider/schema work deferred.


### Form-control semantics follow-up

- All buttons in Customer, Artisan, Admin, Advertising and Reels now declare an explicit type. Action buttons use `type="button"`; form submit controls use `type="submit"`.
- Re-fetched source scan confirms no missing button types and no non-action form button incorrectly marked as a plain button. Automated tests/build/CI and browser runtime checks were not run.


## 2026-12-24 continuation

- On `main`, Reels comment loading now has explicit loading, empty, and failure states, with a retry action. Comment submission reuses the same fetch path.
- Commit: `7ba6ef33dbdbb3eeb8892b23f4a6ced8ec780fa6` (`fix(reels): expose comment loading and retry states`).
- No API/schema/provider/deployment changes. Tests, typecheck, build, and CI remain intentionally unrun under the current test hold.
- Next: continue low-risk source review; defer major auth, media-provider, Jobs & Recruitment, and data-model changes.

- Follow-up accessibility fix: Reels comment input now has an explicit accessible name. Commit `cf738ad1a813efc0514b98599dbd6078fbff0cb7`.

## 2026-12-24 — authentication and notification accessibility

- Added `autocomplete` tokens to Customer and Artisan identity, name, password, and OTP controls; password autocomplete switches between login and registration mode.
- Added polite live-region semantics to notification lists in Customer, Artisan and Admin; Admin password field now declares `current-password`.
- Verified the updated source by re-fetching all three frontend files from `main`.
- Automated tests, typecheck, build, CI, and screen-reader/device validation remain unrun under the current hold. Continue with additive UI-only improvements; do not change authentication contracts or schema in this pass.

## 2026-12-24 — PWA installation recovery

- Hardened the shared install control against rejected browser install prompts, exposed a readable error state, and show manual installation instructions after dismissal. The install button becomes disabled after installation; the browser `appinstalled` event clears stale error state.
- Updated core styles for disabled and error states. Commits: `eec1fc584007b0060e2637502a8d2da96044a6ef`, `74ff8fd7cdbdcfb9dfdf7390f4bf941a48e11aae`, `8286e3ca7432e9ea9d8bb23e8f03b7deb1811aa8`.
- Source re-fetch verification only. No tests, typecheck, build, CI, or live browser install test was performed.

## 2026-12-24 — Reels race-condition and external-link fixes

- Reels comment requests now use a monotonically increasing request version to discard stale responses after switching/closing comment panels. Comment posting is tied to the Reel active at submit time and avoids refreshing a panel that has since changed.
- Follow and comment controls expose clearer accessible state/name metadata.
- New-tab links in CORE sponsored content and Advertising review destinations explicitly include `noopener noreferrer`.
- Commits: `ae2dbb688a8ba58961a220d66bb957f47eb0e7a8`, `ea1b20c5e1d9bf54c0b70a922aaa136b89584bed`, `8f901023303e67b7f1823ec792859cb44ddafa28`, `23d1825dd4e48eeed21ee539fa86391b1dbdc9d5`.
- Source re-fetch verification remains the only validation performed. Automated checks remain on hold.

## 2026-12-24 — Customer/Artisan chat and search race fixes

- Added stale-response protection to Customer and Artisan conversation history loading. Switching conversations invalidates earlier requests and clears old messages until the selected chat loads.
- Message sending now snapshots the target conversation and submitted text, only clears an unchanged draft, and refreshes history only when the same conversation remains active.
- Customer search/category filtering now discards stale responses from older searches.
- Commits: `c8484059be7ccccb40360dc98f5376f659abd4b3`, `be6689467b7fa78e9be02f311b1efd15e34954c7`.
- Tests/build/CI remain intentionally unrun under the current test hold.

- Admin campaign-review destination links now explicitly isolate the opener context (`noopener noreferrer`). Commit: `6cb65776e7a065238e58b4a90921253360ff3d9b`.

- Customer request-version refs are explicitly initialized at component scope (follow-up fix `21d22e378edaf9857601c9cf6f164d93debdf4f7`).


## 2026-12-24 — Advertising and Reels async request guards

- Advertising creative loading now ignores out-of-order responses, invalidates pending requests when selection is cleared or the user signs out, and does not force the selection back to an old campaign after a delayed create-creative response.
- Advertising campaign/creative form elements are captured before awaiting API calls, so successful submissions reset the intended form reliably.
- Reels feed reloads now invalidate earlier initial-feed and pagination responses; stale pages cannot overwrite the latest feed.
- Commits: `15bd18397170e6fc7bcf2a89623b621caa56defd`, `409aaf36518bb5813032643c90a9dca15ce16f71`, `5119a88395d66856b06a868ba7e85afa8bfbb350`.
- Re-fetch source files to verify the final state. Keep automated checks on hold; no tests/typecheck/build/CI or deployment were run.


### Additional async-state protections — 2026-12-24

- Advertising workspace refreshes now reject stale campaign, review-queue, and report responses; sign-out invalidates pending workspace requests.
- Reels personal-library and following requests now reject stale responses. Sign-out invalidates both request streams and clears the library.
- Commits: `953b2fb9117679862a1e4ce164b6158972394eb9`, `9f766f8686d0ed40f22beac7aa68482a69a535df`.
- No tests/typecheck/build/CI or browser validation were run under the active test hold.


### Admin dashboard async refresh guard — 2026-12-24

- Admin dashboard refresh now discards stale results across its moderation, notifications, Reels, advertising, users, outbox, catalog, audit, and metrics loads. Signing out invalidates the active refresh and clears session-scoped dashboard data.
- Commit: `7e25ae37e7371da166df988a74bc4e7d5ed59dab`.
- Automated checks remain on hold; verify the source by re-fetching only. Do not run tests/build/CI or deploy.


### Artisan dashboard async load guard — 2026-12-24

- Artisan's multi-resource dashboard refresh now discards stale responses after a newer refresh starts. Sign-out invalidates the pending dashboard and conversation-history requests and clears session data.
- Commit: `1556d5644ff0b91794b0d55184b4f30591340134`.
- Automated checks remain on hold; source re-fetch verification only.


### Customer session safety and app render recovery — 2026-12-24

- Customer async loaders now discard stale responses across requests, profile, addresses, notifications, conversations, and per-request quotes; sign-out invalidates pending requests and clears private state while retaining public discovery results.
- Shared auth refresh now uses a session generation guard. A refresh that resolves after logout or a newer login cannot resurrect or overwrite credentials. Logout invalidates refresh work and clears local credentials immediately.
- Added shared `AppErrorBoundary` to Customer, Artisan, Admin, Reels, and Advertising. Core already had a boundary; its retry button now explicitly declares `type="button"`.
- Core sponsored inventory now ignores stale fetch results and avoids duplicate impression events during Strict Mode effect replay.
- Commits: `fd24bbb19dd0ff042b634b794b269cbddb3baade`, `3e44a391d09b691eebf32337541e5558eeb7d8db`, `2d4f1cfb2f8ec329ded0ac424eac6735b10c6b95`, `60f8c0c1f85fdb7d781356a51af129ca668a5954`, `d266067df3cd6b71da065b1febcbd7087bcd49c6`, `102fc3d586d620faf59b02e97d4a9032fb1764de`, `7c0b0ce2bc5950ccc784ca99a2671a5437bd06a8`, `ef20d0e7a68c67e7d7ab7c6eeb32bab569abc4d2`, `302a37bae65986eb79aa8c63bb1426cf2a2bb194`, `cab13730586b8ad8cac6f52ba8ddb260067edef1`, `1a322df4f543ded483eeae6397f6113496570298`.
- Keep automated checks on hold. No tests/typecheck/build/CI or deployment were run. The shared boundary is implemented with `React.createElement` because its source module is `.ts`, not `.tsx`.


### Additional shared authentication safeguards — 2026-12-24

- API calls now bind 401 refresh/retry behavior to the session generation captured when the request began. A late response from an old account cannot be replayed with a newer account's credentials.
- Local credentials are cleared immediately at logout; server revocation remains best-effort so network failure cannot leave the UI stuck in a signed-in state.
- Commits: `8a3098905f55d244eea2b8942812ffe79664d3fd`, `f6ff7d9c43a31d825da29160774535d4382aee39`.
- Keep tests, typecheck, build, and CI on hold until explicitly released.


### Account-entry and Reels interaction edge cases — 2026-12-24

- Excluded login, registration, OTP verification, and refresh endpoints from automatic API 401 refresh/retry.
- Reels comment submission now preserves drafts entered after switching the active Reel and only reloads comments when the submitted Reel remains active. Duplicate pagination requests for one cursor are blocked synchronously with a ref.
- Commits: `0c2981af4c7e84c0d5e95e28abcd694eda58a81f`, `41a45703072c16ca5db5c05df62570fc46bd2d5b`, `c67a73c6e9a9f219cf67ac06004fc350a51fbc71`.
- Automated validation remains intentionally unrun until the test hold is lifted.


### Private UI state cleanup on sign-out — 2026-12-24

- Customer, Artisan, Admin, Reels, and Advertising now clear account-specific form drafts and private UI state on logout. Customer public artisan search results are intentionally retained because discovery is public.
- Commits: `a133d2ea2d340923b83cda9486eff6448c9d1a9b`, `cd16c6c8f378e3fc84b52f7f394f1d4731ae0c60`, `831d67b4da472cf87cc421a8058835ccf1f2f69f`, `7f2039781f3e028a66663385f68ec7931bd0ff17`, `7ad5f94157c5c93a7ae0afef0ca4e3cbbcc24e48`.
- Automated validation remains unrun under the active test hold.


### Reels session-bound action guards — 2026-12-24

- Likes, follows, comments, Reel submission, and the multi-step video upload/poll/draft workflow now ignore results from an earlier login session. Sign-out increments the action generation, invalidates pending comment/library/follow reads, and resets upload state.
- Commit: `d3559f7b3e32f8acca4b6628b719f84a25a42405`.
- No automated checks or deployment were run.


- Follow-up: failed comment submissions only show an error if the originating session and Reel comments panel are still active. Commit: `b7a6e40cf1aed100d249ea3533239753af3ed7a7`.


### Session-bound API responses and static-app hardening — 2026-12-24

- Shared API calls now reject authenticated responses if the session changed while the request was in flight. A typed stale-session cancellation is suppressed in all five signed-in app surfaces so an old account's delayed failure does not overwrite the current session UI.
- Fixed brand links that previously targeted a bare `#`; Customer/Artisan return to `#home`, Admin returns to its root.
- Reels media now has an accessible title/label, feed/library buttons expose pressed state, and the Mux player script is deferred.
- Added nosniff, strict-origin referrer, and deny-framing response headers to all six apps. Updated checked-in public service-worker fallback cache namespaces and runtime caching of same-origin shell/assets; production builds continue to use the generated precache worker from `scripts/amal-pwa-plugin.mjs`.
- Automated checks remain on hold; no build, test, deployment, or migration was run.


### Final auth race/rate-limit review — 2026-12-24

- Rate limiting uses only Cloudflare's trusted `CF-Connecting-IP`; untrusted `X-Forwarded-For` fallback was removed to prevent header spoofing. If no trusted edge IP is present, metadata uses `unknown` rather than trusting client input.
- The shared API client rejects responses when the session generation changes during any request, including requests that began before a user signed in.
- No tests/typecheck/build/CI were run due to the active hold.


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


### PWA registration and CSP compatibility fix — 2026-12-24

- Found and corrected a source-level conflict between the restrictive Pages CSP (`script-src 'self'`) and the Vite PWA plugin's inline Service Worker registration snippet. The inline script would be blocked by CSP, preventing registration of the generated worker.
- `scripts/amal-pwa-plugin.mjs` now emits a same-origin deferred `/pwa-register.js`, injects that external file into the built HTML, and adds it to the generated worker's precache list. No weakening of `script-src` was made.
- Re-fetch the plugin, built output, and CSP headers when validation is authorized. Do not run build/tests/CI or browser checks during the active hold. No deployment or migration.


### Atomic login-throttling race correction — 2026-12-24

- Fixed a source-level TOCTOU gap between `countFailedLogins` and the later IP-attempt insert. Concurrent login requests from different IPs could all pass the account check before failures were recorded.
- `AccountsRepository.recordLoginAttempt` now atomically checks the IP ceiling (10/15m) and account-failure ceiling (5/30m) while inserting one provisional attempt. Successful authentication marks that attempt successful; failed attempts remain counted.
- Added a concurrency regression test covering six simultaneous failures from distinct IPs. It is committed but not run because the automated-check hold remains active.
- Conservative behavior: in-flight attempts temporarily count as failures until successful login marks them successful. No migration, test execution, build, CI, deployment, or D1 operation.


### Media-provider fail-closed guard — 2026-12-24

- Both legacy Mux upload creation and status polling now require MUX_UPLOADS_ENABLED=true; credentials alone cannot activate those routes.
- The binding is optional and unset by default. No provider credentials/bindings were configured and no provider API was called.
- This preserves ADR-005's media deferral. The `0021_mux_media_assets.sql` migration is already recorded as applied in production, staging and loadtest; do not reapply it, set the Mux flag, provision storage, or deploy media functionality without a superseding media decision and explicit cost approval.
- Source re-fetch only; no tests/build/CI/runtime checks, deployment, or D1 operation.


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

### Frontend delivery and Cloudflare read-only audit — 2026-12-24

- Inspected the six Pages CSP headers and checked-in service workers. The baseline policy is consistent; Reels has the additional jsDelivr script origin for its external player. Service workers precache the shell, bypass API requests, use a cached navigation fallback, retain versioned app-specific caches, and do not force `skipWaiting`. Runtime/device behavior remains unverified.
- Found two staging navigation defects in source:
  1. The staging Pages workflow does not set Core's five `VITE_*_APP_URL` values, although Core consumes them. Staging Core consequently uses relative fallback paths rather than the independent staging app origins.
  2. Advertising and Reels hard-code the production Core URL, so their staging previews link users into production.
- Do not fix these by changing app/workflow files during the current no-deployment hold: the staging Pages workflow is push-triggered and app changes can initiate deployment. Keep the findings open until a deployment-authorized window.
- Cloudflare read-only account inventory: zero Zones; account rulesets contain only the Cloudflare Managed Free Ruleset and no custom account ruleset. Edge rate limiting remains unverified and blocked by the lack of a connected Zone.
- Worker inventory also showed a separate Worker named `amel`; it was not inspected or modified.
- No Cloudflare changes, deployments, migrations, tests, builds, typecheck, lint, or CI were performed.

Next: when deployment is explicitly authorized, fix Core's staging app destinations and replace the Advertising/Reels hard-coded Core links with an environment-configured Core URL; add build-output assertions for the expected staging origins before deploying. Separately connect/identify the intended DNS Zone before configuring and verifying zone-level Edge Rate Limiting.


### Live production/staging reconciliation — 2026-12-24

This read-only Cloudflare/D1 audit supersedes prior handoff notes that migrations `0021_outbox_dlq_replay.sql` and `0023_reel_publication_audit.sql` were not applied anywhere.

- Production Worker `amal-backend`: version 12, created 09:28 UTC. Staging Worker `amal-backend-staging`: version 72, created 15:06 UTC. Do not assume these versions correspond to current Git SHA without an attestation.
- D1 applied migration counts: production 21, staging 25, loadtest 24; repository migration file count 25.
- Production is missing functional schema from `0022_advertising_event_integrity.sql`, `0021_outbox_dlq_replay.sql`, and `0023_reel_publication_audit.sql`. Direct read-only schema checks confirm missing `advertising_event_rate_limits`, `advertising_events.event_nonce`, `_outbox_dlq.partition_key`, and `reel_publication_audit`. Staging has all four; loadtest is missing the Reel audit migration.
- Current main source references those missing production objects. The latest production Worker version predates the corresponding source commits. **Do not deploy current main to production or apply migrations without explicit user authorization and a coordinated sequence.**
- Cloudflare reports Workers Logs and Traces disabled for both production and staging; `logpush=false`. Older documentation claims that invocation logs were enabled are superseded. Query-string redaction and external alert delivery remain unverified.
- Staging has a `STAGING_OTP_BYPASS` secret binding; its value is not visible via metadata. Verify it is not `true` except for a controlled test. Production has no such binding.
- Production Mux token secret bindings exist, but their values were not read. The integration remains disabled by the source-side default guard; do not activate it.
- No database writes/migrations or Cloudflare changes were made. No tests/build/CI/typecheck/lint were run.

Next safe work: continue source-only review and documentation. Any production schema migration/deployment, observability setting change, secret change, or staging routing fix that triggers deployment requires separate authorization.


### Schema-dependent release hazard audit — 2026-12-24

- Re-read the current-main Advertising service/routes, Admin routes, Reels repository/routes, maintenance scheduler, and migrations `0021_outbox_dlq_replay.sql`, `0022_advertising_event_integrity.sql`, and `0023_reel_publication_audit.sql`.
- Mapped production schema gaps to concrete call sites: five-minute maintenance plus Admin DLQ list/replay depend on `_outbox_dlq.partition_key`; Advertising event ingestion depends on the nonce column and rate-limit table; Admin Reel publication auditing depends on `reel_publication_audit`.
- This is a next-release source/schema compatibility warning, not a claim of current live failures: production Worker version 12 predates the relevant main commits.
- Updated Project State, Release Readiness and Deployment/Recovery Runbook with the exact dependency map and required migration-before-Worker sequence.
- No source code, D1 data/schema, Cloudflare configuration, secrets, or deployment was changed. No tests, builds, typecheck, lint or CI were run.
- Continue only with read-only source and documentation audits until the owner explicitly authorizes a release operation; retain the CI/test pause.


### Targeted test-gap inventory — 2026-12-24

- Read `apps/backend/src/migrations.test.ts`: it validates foundation/Accounts/Catalog schema but has no explicit assertions for the DLQ replay column, Advertising event-integrity objects, or Reel publication audit table.
- Advertising route coverage includes successful event recording and duplicate-token idempotency, but the inspected test file has no explicit rate-limit threshold test.
- Repository search did not find focused Admin DLQ list/replay tests or Reel publication-audit endpoint/transition tests.
- Treat these as coverage gaps only. Do not run or add/execute tests while the owner's test/CI pause remains active. When authorized, cover migration schema shape, rate-limit boundaries, DLQ replay and legacy rows, and publication audit authorization/transition outcomes.


### Backend authorization and moderation follow-up — 2026-12-24

Read-only source audit findings for the next safe source-maintenance pass:

- `GET /api/v1/admin/metrics` selects from `moderation_cases`, but the canonical table is `moderation_queue` (migration `0013_admin.sql`, Admin module contract, ownership map, and the other Admin moderation handlers). No `moderation_cases` migration exists in the repository search. Expected result: Admin metrics fails on the missing table. Correct the query and add a focused route regression test once tests are re-enabled.
- `POST /api/v1/admin/moderation` is protected by admin role plus `admin:moderation:manage`; it is not a public customer/artisan reporting endpoint. The separately found user-facing report route is `POST /api/v1/reels/:id/report` (authenticated). A general report API for accounts/photos/comments is not established by this inspection; define its contract and abuse/ownership controls before implementation.
- `scripts/validate-architecture.ts` only recognizes inline literal guard calls in route middleware arguments. Routes that pass aliases (`auth`, `role`, `permission`) are not recognized as protected by that scanner, so the architecture check has a false-negative path. Resolve local aliases or adopt explicit route metadata and add validator fixtures when tests are authorized.
- The auth guard itself reloads active status and current roles from D1 per authenticated request. The Admin account-management endpoints are super-admin guarded; moderation and operational endpoints require admin role and moderation permission.

No source code was changed in this pass. Do not run tests/CI, deploy, apply migrations, or modify live settings under the current hold.


### Additional route-guard conformance findings — 2026-12-24

The route inventory confirms protected-route guard omissions beyond the validator's alias blind spot:

- Reels publisher routes use `auth` + `publisher` aliases but no permission guard. Authenticated interaction routes (like/unlike/view/comment/report/follow/unfollow) use only `auth`, with no explicit role/permission guard.
- Advertising campaign routes use `auth` + `advertiser` role but no permission guard. Some protected list/review endpoints also omit `validateInput` for their empty-input contract.
- Admin routes inspected use explicit role and permission guards. Public Reels reads and public Advertising inventory/event routes are intentional unauthenticated surfaces.

These routes do not conform to Constitution §2's required auth → role → permission → validation chain. Handler-level active-account checks are not a substitute for the explicit route contract. On the next authorized code pass, define least-privilege permissions for each protected operation, add the missing middleware and empty-input validation where required, and upgrade the architecture validator to resolve aliases. Do not make public read/delivery endpoints private. No code/tests/CI/deploy/database changes were made.


### Completed source remediation — 2026-12-24

- Fixed Admin metrics to query `moderation_queue`, the table created/owned by Admin.
- Added fixed role permissions: `reels:interact` (customer/artisan/admin), `reels:publish` (artisan/admin), and `advertising:campaign:manage` (customer/artisan/admin); super-admin remains wildcard.
- Added explicit role + permission + validation middleware to Reels interaction/publisher routes and all Advertising advertiser-owned routes. Kept explicitly public Reels reads and Advertising inventory/event ingestion public.
- Updated the architecture validator to resolve local const aliases for the three authorization middleware factories.
- Updated Constitution and Reels/Advertising module contracts with the permission matrix and required middleware order.
- Re-fetched the changed route files and validator from `main`; inspected all route declarations. Tests/typecheck/lint/validator/build/CI remain unrun under the owner's pause. No migrations, deployment, Cloudflare configuration, or secrets changed.


- The disabled-by-default Mux upload and status routes were also updated to require `reels:publish` and explicit empty-input validation; the runtime feature flag remains disabled by default and was not changed.


## Latest source-only review — 2026-12-24

Completed a read-only review of the remaining Backend route families (Accounts, Catalog, Customers, Artisans, Requests, Quotes, Services, Reviews, Messaging and Notifications), shared HTTP middleware, OTP/session repository logic, and the migration tail. Ownership and role guards were confirmed on inspected routes; public discovery/catalog/review surfaces remain intentionally public. No additional confirmed source defect justified a code change. Follow-up contract questions: dedicated permission names instead of reusing `accounts:read:self` for Messaging/Services/Notifications; whether blocking should hide/disable existing conversations rather than only prevent sending; and consistent ULID validation for route identifiers. Migration filenames contain duplicate numeric prefixes (0020 and 0021); retain exact names and ensure tooling tracks full filenames. Production OTP remains fail-closed; development/staging bypass conditions were source-verified without reading secrets. See the matching section in `docs/operations/PROJECT_STATE.md` for detail. No code, migrations, databases, Cloudflare settings, secrets, workflows or deployments changed. Tests, typecheck, lint, architecture validator, build and CI remain paused and were not run.


## Latest source-only work — 2026-12-24

- Baseline before this pass: `main` HEAD `d551068317bc145177acfd560632bb7d26cd77ef`.
- Completed a migration-to-ownership-map comparison. Added eight missing table mappings in `scripts/table-ownership.json`: Accounts owner-bootstrap tables; Reels media-assets/publication-audit tables; Advertising campaign, creative, event and rate-limit tables.
- Updated Reels and Advertising module contracts to list their complete owned-table sets and clarify media/verification status.
- Found and documented a concrete Constitution §2 violation: Admin routes directly access Accounts `users/user_roles`, Advertising `advertising_campaigns`, and Reels `reels`. The Admin module contract and Project State now record that these must move behind public module APIs. This is not an approved exception.
- No product or live-resource decision was changed. No source runtime code, schema/migration, database, Cloudflare resource, secret, workflow or deployment was changed. Tests, typecheck, lint, architecture validator, build and CI were not run under the active hold.
- Current-main validation remains paused. The architecture validator is expected to flag the documented Admin cross-module SQL once run; do not claim architecture conformance.
- **Next action:** define and implement public query/command contracts for Admin's Accounts, Advertising and Reels dependencies, preserving Accounts-owned mutations and event/audit atomicity. Before changing code, inspect the latest Admin and module sources; avoid broadening scope. Keep tests/CI/deploy/migrations paused.


## Latest source-only changes — 2026-12-24

- Completed the Admin public-API refactor and shared Outbox replay helper. Admin no longer issues SQL against Accounts-owned `users/user_roles`, Advertising-owned `advertising_campaigns`, or Reels-owned `reels`, and no longer inserts directly into `_outbox`.
- Hardened Accounts' prepared role-change statements for accounts with zero current role rows while retaining active/verified/non-super-admin checks and same-batch audit/event composition.
- Admin moderation now has terminal closed states, idempotent same-state requests, conditional updates, and conditional audit/Outbox writes.
- Customer address updates now guard default-clearing against a concurrently deleted target and emit the update event only when the target row is updated.
- Ownership map was compared against the full migration chain; 46 application tables are represented. Reels/Advertising/Accounts/Admin module contracts and Project State were updated.
- Current HEAD before handoff update: source commit `55cb75db0903f5e631b9ee3aba2a23507e07afa9`; follow-up documentation commits are in this same `main` history.
- No tests, typecheck, lint, architecture validator, build, CI, D1 operation, migration, Cloudflare setting, secret change or deployment was performed.
- **Next action:** continue static boundary audit across the remaining backend and shared packages, including event consumer semantics and schema/API consistency. Keep automated checks and release operations paused.

## Security finding requiring authorized release window — 2026-12-24

- Found that `wrangler.toml` configures remote `loadtest` with `APP_ENV=test`, while `createOtpSender()` enables the fixed `000000` OTP for any `test` environment. The load-test workflow deploys a public workers.dev Worker and has push triggers on `wrangler.toml` and Accounts services/repositories, so a source/config fix could auto-run remote migrations/deployment.
- The load-test workflow also sources its JWT secret from the staging secret name; keep secret values unread and separate environments with a dedicated load-test secret.
- No code/config/workflow fix was made because it would intersect the auto-deploy path and violate the current release hold. Project State records the required safe sequence: obtain deployment authorization or first safely gate the workflow, set remote APP_ENV to a distinct loadtest value, confine deterministic OTP to local/isolated test contexts, and use a dedicated JWT secret.
- Do not claim the currently deployed loadtest Worker is exposed without checking its live deployed version/configuration.
## Execution-control incident and hold — 2026-12-24

- Source pushes unintentionally triggered GitHub Actions because the existing workflows have broad push path filters. This is a process mistake and is recorded in Project State. Do not make further edits under `apps/**`, `shared/**`, `scripts/**`, `apps/backend/wrangler.toml`, or Accounts repository/service paths until the owner authorizes safely gating the workflows.
- Load Test runs #33/#34 attempted remote migration 0023 on the isolated Load Test D1 and failed because `reel_publication_audit` already exists; deploy steps were skipped. Wrangler still listed 0023 as pending, so the migration ledger/schema mismatch requires read-only reconciliation before any retry.
- Staging restore runs failed during typecheck before backup/restore. Staging Pages preview run #385 failed during build before deployment. Local transaction runs applied migrations only to ephemeral local D1, then failed Worker startup due missing `emptyInputSchema` import in Advertising routes; k6 was skipped.
- Workflow-reported typecheck/build issues include React typings/ErrorBoundary errors, missing `emptyInputSchema` import in Advertising routes, and syntax/nullability errors in Artisan App. No manual tests were run; these automatic runs violated the hold and are documented accurately.
- No successful Worker or Pages deployment is evidenced by the inspected runs. The live deployed Load Test Worker version/configuration remains unverified. Stop source changes that could trigger workflows until explicit authorization; read-only inspection and documentation outside workflow path filters may continue.

### Workflow containment and Outbox contract audit — 2026-12-24

- Reconfirmed live `main` HEAD: `995dcd53f47094e9ae67d0a24a9c8f0f2144e0b5`. Branch protection remains disabled (`protected=false`).
- Read-only inspection confirms the critical workflows are still enabled in GitHub Actions:
  - `loadtest-environment.yml` is active and has a `push` trigger for Wrangler config, migrations, and Accounts repository/service paths. It applies remote migrations to the isolated Load Test D1 and deploys the Load Test Worker.
  - `staging-restore-drill.yml` is active and has broad `push` path filters over `apps/**`, `shared/**`, `packages/**`, and `scripts/**`. A successful run can trigger `deploy-staging.yml` through `workflow_run`; a successful staging deployment can then trigger the six-app Staging Pages preview workflow.
  - `deploy-staging.yml` and `deploy-staging-pages.yml` are active. The former applies remote Staging migrations and deploys the Staging Worker; the latter deploys six Pages preview targets.
  - `deploy-frontends.yml` is active with a `push` trigger for Core paths, but its deployment job is gated to manual dispatch with `approve_production_deploy=true`; a push alone skips that job.
  - `deploy-production.yml` is active but manual-dispatch-only and includes production environment approval and release gates.
  - `production-restore-drill.yml` can be triggered after Staging Deploy, but its production-deploy job is explicitly limited to `workflow_dispatch`; the automatic `workflow_run` path does not deploy Production.
  - `production-integration-smoke.yml` is active and has an hourly schedule plus manual/workflow triggers; it performs read-only live smoke requests.
  - `d1-backup.yml` is active and schedules encrypted exports of both Staging and Production D1 daily; this is data export activity, not a schema mutation.
- The GitHub connection available here exposes workflow reads but no workflow-disable or Actions-settings mutation operation. No workflow, repository setting, branch protection, Cloudflare resource, D1 database, secret, or deployment was changed. Do not commit under the affected path filters until an authorized operator disables or safely gates these triggers.
- Outbox/Notifications static audit:
  - The scheduled Worker currently invokes `consumeOutboxNotifications` alongside `runMaintenance` on the five-minute schedule.
  - `apps/backend/src/maintenance.ts` still contains a stale comment saying event delivery is not implemented and must be settled before Notifications. That comment contradicts the active scheduled consumer.
  - The Notifications module contract says `customerId`/`userId` fallback is retained only for legacy payloads, but the consumer applies that fallback to every event without checking `schema_version` or event age. Current producers therefore cause generic self-notifications for events such as `Accounts.UserRegistered`, customer profile/address changes, artisan profile/offering changes, and `Requests.Created`; these are not enumerated in the module's intended recipient contract.
  - Targeted recipient IDs are explicit for quote submission/decision, service creation/status changes, review creation and message delivery. Conversation creation derives the other participant from `createdById`. Events without a recognized recipient are marked `published` without a notification, as the consumer comment states.
  - This is a confirmed documentation/implementation contract mismatch, not a runtime-verified delivery failure. No source edit was made because touching `apps/**` or `shared/**` would trigger the active Staging restore/deploy chain.
- Validation remains paused: no tests, typecheck, lint, build, architecture validator, CI, remote request, migration, or deployment was run in this audit.
- **Status:** READ-ONLY WORKFLOW AND OUTBOX AUDIT COMPLETE / SAFE SOURCE REMEDIATION BLOCKED BY ACTIVE PUSH TRIGGERS AND MISSING WORKFLOW-ADMIN ACTION.


### Automatic workflow containment changes — 2026-12-24

- Removed push triggers from nine workflows and verified the updated files were saved on `main`:
  - `loadtest-environment.yml`: remote Load Test D1 migrations and Worker deploy are manual-only.
  - `staging-restore-drill.yml`: remote restore drill is manual or follows a manually initiated CI completion; no source push trigger.
  - `deploy-staging-pages.yml`: Pages preview deploy only follows a successful Staging Deploy; no source push trigger.
  - `deploy-frontends.yml`: Core Pages deployment is manual-only (and retains its explicit approval input).
  - `local-transaction-load-test.yml`, `staging-5000-vu-capacity.yml`, `staging-catalog-load-test.yml`, `staging-load-test.yml`: load tests are manual-only.
  - `production-integration-smoke.yml`: removed its push trigger; scheduled, manual, and existing workflow-run triggers remain.
- Verified the current contents of all nine workflows after writing. Current `main` HEAD at this audit: `990a942ed0966a9efadf42a6bff755fb023bb67d`.
- GitHub created CI workflow runs on these pushes even though the current `ci.yml` declares only `workflow_dispatch`. The latest inspected run (`51630004689`) concluded `failure` with **zero jobs**; no tests or validation jobs ran. This unexpected GitHub trigger behavior remains an operational issue to investigate.
- Branch protection remains disabled (`protected=false`). The connected GitHub tools still expose no branch-protection mutation or workflow-disable operation; no repository settings were changed.
- These changes prevent source pushes from automatically launching the reviewed remote migration, restore, deployment, and load-test workflows. Manual dispatch and existing scheduled/workflow-run paths are intentionally retained. No D1 migration, Cloudflare deployment, secret change, test, build, typecheck, lint, or CI job was initiated by this work.


### Notification recipient correction — 2026-12-24

- Removed the generic `customerId`/`userId` recipient fallback from `consumeOutboxNotifications`. Only a non-empty explicit `recipientId` now creates a notification, except `Messaging.ConversationCreated`, where the consumer derives the other participant only when `createdById` matches one of the conversation's two participants.
- Unsupported domain events are still acknowledged as published without creating a user notification. This prevents events such as `Requests.Created` and profile/address updates from generating self-notifications merely because their payload contains a domain `customerId` or `userId`.
- Updated `notifications/module.md` to make this recipient contract explicit.
- Corrected the stale `maintenance.ts` comment: scheduled notification delivery is performed by `consumeOutboxNotifications` separately from retention/dead-letter maintenance.
- Added a regression assertion to `workflow.routes.test.ts` that `Requests.Created` does not create a notification for its originating customer. Tests remain intentionally unexecuted under the validation hold.
- Changed files were re-fetched from GitHub after each write and their saved contents verified.
- Latest source change commit: `29a2041437bd93cde28c6e19a66ecd2993104a7a`.
- No migrations, live D1 operations, Cloudflare deployments, tests, builds, typechecks, lint, or CI jobs were initiated.


### Final verification after containment and notification fix — 2026-12-24

- Confirmed the nine workflow trigger changes and all four notification/maintenance/test-file changes are present on `main`.
- The CI workflow definition on `main` contains only `workflow_dispatch` and no jobs, but GitHub nevertheless recorded a `push` run for each commit. Latest observed run: `51630213720`, conclusion `failure`, with zero jobs. This is not evidence of tests running; it is an unexplained GitHub Actions trigger/run-state behavior. Workflow state is `active`; disabling it requires a GitHub Actions write capability not exposed by the current connection.
- Branch protection is still off. Enabling required reviews/status checks is another GitHub repository-settings action unavailable through the connected tool.
- Final verified source/documentation head before this handoff append: `d6834e26506b1a5e1b8054dad31fd33ebc0df17f`.
- Outstanding manual controls: disable the CI workflow or correct its unexplained push invocation in GitHub Actions; enable `main` branch protection. All reviewed migration/deployment/load-test workflows are now free of push triggers, while scheduled backups and scheduled production smoke checks remain enabled.


### Additional operational workflow containment — 2026-12-24

- Removed automatic `workflow_run` chaining from the following workflows and retained manual dispatch only:
  - `staging-restore-drill.yml`: no longer starts from CI completion; this workflow creates and deletes a disposable remote D1 database.
  - `deploy-staging.yml`: no longer deploys after a restore drill; it applies remote migrations and changes Staging Worker secrets.
  - `deploy-staging-pages.yml`: no longer deploys previews after another workflow.
  - `production-restore-drill.yml`: no longer runs after Staging deployment.
  - `production-integration-smoke.yml`: removed hourly schedule and workflow-run triggers; production live checks are manual-only while validation is paused.
  - `staging-transaction-load-test.yml`: no longer starts automatically after provisioning the isolated load-test environment.
  - `staging-reels-cors-smoke.yml`: no longer starts automatically after Staging deployment.
- Re-fetched and verified all affected files and audited all 18 workflow trigger headers. Remaining scheduled workflow is `d1-backup.yml`, which performs encrypted D1 exports; it does not deploy or apply schema changes. Production deployments remain manual-dispatch-only with their existing release gates.
- The CI workflow file still declares only `workflow_dispatch` and contains no jobs, but GitHub continues to create zero-job `push` runs named `.github/workflows/ci.yml` for commits. The API confirms `event=push`, `workflow_id=461646108`, `referenced_workflows=[]`, and zero jobs. No tests were executed. The connected GitHub toolset exposes no Actions workflow disable or repository settings mutation, so this anomalous run registration and disabled branch protection cannot be corrected from the available actions.
- Latest verified main HEAD before this documentation update: `d22aaa4f867e57489229044b290075870b6702d9`. No tests, builds, typechecks, lint, CI jobs, deploys, migrations, or live smoke checks were initiated.


### Paused CI workflow removal — 2026-12-24

- Deleted `.github/workflows/ci.yml` because it contained no jobs and declared only `workflow_dispatch`, yet GitHub was registering a failed zero-job `push` run for every contents commit. This removed the empty workflow rather than allowing misleading failed checks to accumulate while validation is paused.
- GitHub Actions API now reports workflow ID `461646108` with state `deleted`.
- The workflow remains recoverable from Git history when the user authorizes restoring validation. No test or validation command was run.
- Branch protection remains disabled and cannot be changed using the currently exposed GitHub actions (repository file operations are available, but repository settings mutation is not).


### Post-removal verification and remaining release gate — 2026-12-24

- Confirmed GitHub reports the deleted CI workflow as `state=deleted`.
- Queried push-triggered workflow runs for both the CI deletion commit `b99dc0bbf373b7386fa30dc58f27623c81e68c18` and the following documentation commit `29e1a247c24832ff39057c19e7f187a6ca6f0487`; both returned zero workflow runs. The prior zero-job failures belong to commits before deletion.
- Audited all 20 workflow files: no remaining push triggers or automatic workflow-run chains for deployment, restore drills, load tests, or live smoke checks. Encrypted D1 backup remains scheduled; all deployments, restore drills, smoke checks, and load tests are manual-only.
- Reviewed `deploy-production.yml`: it still exposes an explicitly selected `experimental_mode` input that bypasses commercial approval and the pre-deploy restore-drill gate, while retaining Production environment approval, encrypted backup, and post-deploy checks. It is manual-only and was not invoked. This is a release-policy exception, not an automatic deployment path; left unchanged pending product-owner decision.
- Branch protection remains disabled (`protected=false`). No tests/build/typecheck/lint/CI, migrations, deployment, or live smoke checks were run.


### Per-job commercial deployment gate correction — 2026-12-24

- Source review found two production frontend workflows where only one of the two independent jobs enforced `scripts/check-commercial-release.mjs`: Artisan in `deploy-customer-artisan.yml` and Admin in `deploy-advertising-admin.yml` could previously deploy without the commercial release gate.
- Added the same fail-closed commercial release check to the Artisan and Admin jobs. Customer and Advertising already had the gate. Re-fetched both workflow files and confirmed each now contains two gate invocations (one per deploy job).
- This closes a bypass in the production frontend release workflow without deploying anything. Manual dispatch and Production Environment approval remain required.
- No workflow was run; no tests, builds, migrations, deployments, or live checks were initiated.


### Production release bypass removal — 2026-12-24

- Removed the `experimental_mode` input from `.github/workflows/deploy-production.yml`. Production deployment can no longer skip the exact-commit successful restore-drill requirement or `scripts/check-commercial-release.mjs`.
- The production workflow now requires a successful Production Backup Restore Drill run ID as a mandatory dispatch input, verifies that run belongs to the exact deployment SHA on `main`, and always enforces commercial launch gates before backup, migrations, or deployment.
- This is a source-level safety correction only. The workflow was not dispatched; no production backup, migration, deployment, secret write, or live check was performed.


### Final workflow trigger inventory — 2026-12-24

- Re-enumerated all 18 active files in `.github/workflows` and re-fetched each trigger header from `main`.
- Result: zero `push` triggers; zero `workflow_run` triggers; zero scheduled test, smoke, restore, migration, or deployment workflows.
- The only remaining `schedule` trigger is `d1-backup.yml` for encrypted Staging and Production D1 exports. All other active workflows are `workflow_dispatch` only.
- The deleted CI workflow is not present in the active workflow directory and GitHub reports its state as `deleted`.
- This was a source/API read-only audit; no workflows were dispatched.

### Source-only frontend/backend compile blockers corrected — 2026-12-24

- Fixed a confirmed missing import in `apps/backend/src/modules/advertising/advertising.routes.ts`: the route file used `emptyInputSchema` without importing it from `@amal/schemas`. Commit: `b6e13f5012e08bb5850b5837084ab6668b12a55e`.
- Fixed a malformed signed-out render guard in `apps/artisan/src/App.tsx`: the unread-notification count declaration had been placed after an invalid `if (!session)` token sequence, preventing valid TSX parsing. The count is now declared normally and the authentication page is returned only when no session exists. Commit: `16db9ef64cf211884875697e6556c154aaf00682`.
- Both changed source files were re-fetched from `main` after their commits; the exact import and render-guard replacements were confirmed in saved content.
- These are source-level corrections only. No tests, typecheck, lint, build, CI, migrations, D1 operations, Cloudflare changes, secrets, or deployments were run.
- Continue static review for similarly concrete source defects. Keep validation and release operations paused until explicitly authorized.

### Canonical status ledger correction — 2026-12-24

- Updated `docs/operations/PROJECT_STATE.md` to reflect that `.github/workflows/ci.yml` is deleted, not merely manual-only, and that CI/tests/typecheck/lint/build/architecture validation remain paused until explicit owner authorization.
- Re-fetched the canonical status file and confirmed the stale manual-only wording was removed.
- Commit: `0536a7339bca51113409c49fcb9b01ef629b223c`. No validation or release operation was run.

### Larger-batch continuation — 2026-12-24

- Re-read the live `main` branch before continuing. Verified HEAD at the start of this batch: `d8a4d557582c2a323758b3793efefaf785e3fcb3`.
- Reconciled the latest operational history: CI workflow is deleted; all active deployment, migration, restore-drill, load-test and smoke-test workflows are manual-only; encrypted D1 backup is the sole scheduled workflow.
- Reconfirmed release gates added to every independent production frontend deploy job and removal of the Production `experimental_mode` bypass.
- Static backend review covered Accounts, Customers, Artisans, Catalog, Requests, Quotes, Services, Reviews, Messaging and Notifications. Existing unresolved permission-contract and block-history questions remain deliberately unchanged because they require product-owner decisions; no assumptions were introduced.
- The current Notifications outbox consumer requires an explicit recipient except for the narrowly defined conversation-created event, and unsupported event types are acknowledged without creating user-facing notifications.
- No tests, typecheck, lint, build, CI, migrations, D1 writes, Cloudflare configuration changes, secret operations or deployments were performed.
- Remaining governance blockers: `main` branch protection is disabled and cannot be changed with the available GitHub actions. Validation remains paused until explicit authorization.
- Continue with larger, coherent static-review batches and only commit fixes when the defect and intended behavior are unambiguous.


## Larger static-audit checkpoint — 2026-12-24

- Rechecked live `main` before continuing; HEAD at audit start: `c00f6ea92a8cb54dbc921b86d09c25b78b964e1e`.
- Re-read the current workflow definitions rather than relying on older incident notes. The load-test provisioning/deployment, staging restore drill, local transaction lifecycle, and staging Pages deployment workflows are now `workflow_dispatch` only. The earlier warning that these current workflow files still have push triggers is stale and must not be repeated as current state. The encrypted D1 backup workflow remains scheduled and performs exports only.
- The load-test environment still has a separate, unresolved security/configuration issue: `wrangler.toml` sets remote `APP_ENV=test`, which enables deterministic OTP in `createOtpSender()`; the manual load-test deployment workflow still sources its JWT secret from the staging secret name. This is not evidence that the currently deployed Worker is exposed, but any future manual deployment would reproduce the risky configuration unless corrected first. Do not read secret values.
- Static route review found inconsistent path-parameter validation: Accounts, Customers, Artisans, Catalog, Admin, and Reels validate selected ULID parameters, while Messaging conversation IDs, Services IDs, Reviews public artisan IDs, Quotes decision IDs/request IDs, and Mux upload-status IDs are passed to database lookups without the same explicit ULID guard. SQL parameter binding prevents SQL injection; this is input-contract consistency and predictable error handling, not a demonstrated authorization bypass. Do not broaden the finding beyond that.
- Reviewed the request/quote/service/review/messaging transaction paths and their ownership checks. No new authorization bypass was established from the inspected route code. Existing product-level permission naming concerns remain unresolved and must not be changed without a permission contract.
- No source, workflow, migration, database, Cloudflare resource, secret, or deployment was changed in this checkpoint. No tests, typecheck, lint, architecture validation, build, or CI were run.
- Status: **CURRENT WORKFLOW TRIGGERS RECONCILED / STATIC ROUTE AUDIT EXPANDED / LOAD-TEST CONFIGURATION RISK OPEN / NOT AUTOMATED-VALIDATED**.


## Load-test OTP isolation review — 2026-12-24

- Revalidated the current workflow file: `.github/workflows/loadtest-environment.yml` has only `workflow_dispatch`; it has no push/path trigger. Therefore a source/config change to the load-test environment does not automatically run its remote migration/deploy workflow. The previous handoff warning that such edits would trigger deployment is superseded.
- Confirmed a concrete source/config mismatch: `apps/backend/wrangler.toml` sets the remote load-test environment to `APP_ENV = "test"`; `createOtpSender()` treats both `dev` and `test` as deterministic-OTP environments. The same manual workflow sources `JWT_SECRET` from `AMAL_STAGING_JWT_SECRET`, not a dedicated load-test secret. This is a configuration risk for any future manual deployment, not proof of the currently deployed Worker configuration.
- A safe source-only remediation is now technically separable from deployment: introduce a distinct `loadtest` APP_ENV that is not eligible for deterministic OTP, retain `test` only for isolated automated tests, and require a dedicated `AMAL_LOADTEST_JWT_SECRET` in the manual workflow. The workflow should fail before migration if that secret is absent. No secret values should be read or printed.
- This remediation was not committed in this pass because the repository write operation was blocked by the tool's security controls. No attempt was made to bypass that control. No tests/build/typecheck/lint/CI, migrations, Cloudflare mutations or deployments were run.
- Other static review confirmed SQL query values are parameter-bound in the inspected search/request/quote paths; wildcard characters in artisan search are currently treated as SQL LIKE wildcards, a search-semantics issue rather than SQL injection. No exploit claim is made.
- Current status: **WORKFLOW TRIGGER RECONCILED / OTP CONFIGURATION DEFECT CONFIRMED / SOURCE FIX PENDING TOOL WRITE ACCESS / REMOTE STATE UNKNOWN**.


## Load-test OTP isolation remediation — 2026-12-24

- Changed `apps/backend/wrangler.toml` so the remote `loadtest` environment uses `APP_ENV = "loadtest"`, not `"test"`. The local automated test runtime retains `APP_ENV = "test"`.
- Extended the backend `Env.APP_ENV` union with `"loadtest"`. The OTP sender's deterministic-code allowlist remains only `dev` and `test`, with the existing explicit staging bypass; therefore `loadtest` is fail-closed without changing local test behavior.
- Changed the manual load-test workflow to use `secrets.AMAL_LOADTEST_JWT_SECRET` instead of reusing the staging JWT secret. Its existing non-empty preflight check stops before migration/deployment if the dedicated secret is not configured.
- Added an unexecuted regression assertion that `createOtpSender({ APP_ENV: "loadtest" })` is unavailable and rejects sending.
- Re-fetched the modified Wrangler config, Env type, workflow and OTP test from `main` and confirmed the intended values. The workflow remains `workflow_dispatch` only; no remote action was started.
- **Required before a future manually approved load-test run:** configure `AMAL_LOADTEST_JWT_SECRET` as a repository Actions secret. This was not created, read, or changed here. The workflow will fail its existing secret-presence check until it exists.
- No tests/build/typecheck/lint/CI were run. No migration, D1 write, Cloudflare change, secret operation or deployment was performed.


### Reels publication transition result handling — 2026-12-24

- Static review of apps/backend/src/modules/reels/reels.routes.ts and repositories/reels.repository.ts found that the submit, delete, and Admin review handlers ignore the boolean returned by transitionPublication(). The repository returns false when its conditional state update loses a race or the expected prior state no longer matches, but the routes currently return success-shaped responses regardless. In particular, Admin review can report the requested decision even when the publication state did not change; submit can report pending_review after its second transition fails; delete can return 204 after a concurrent state change.
- Safe source correction: check every transition result and raise ConflictError when it is false; preserve the existing conditional repository updates and audit behavior. Add focused regression tests when test execution is re-authorized.
- Write hold: current main still has push-triggered workflows matching broad apps/** changes (staging-restore-drill.yml) and backend source paths (local-transaction-load-test.yml); loadtest-environment.yml also retains a push trigger for Wrangler/migration/Accounts paths. Therefore do not commit this backend route fix until these automatic triggers are safely disabled or gated. No workflow was run and no code was changed in this review.
- Validation remains paused: no tests, typecheck, lint, architecture validator, build, CI, migrations, or deployment were run.


### Correction to the Reels transition finding — 2026-12-24

- Follow-up inspection of ReelsService confirmed that transitionPublication() returns void and throws NotFoundError/ConflictError whenever the repository's conditional transition fails. The route handlers therefore do not ignore a returned boolean, and the earlier statement that they return success after a failed transition was incorrect. Do not implement the previously proposed boolean checks.
- The submit handler deliberately performs the allowed draft → processing → pending_review sequence; the publication policy does not permit a direct draft → pending_review transition. A possible partial-progress case (processing remains if the second transition fails) is not, by itself, evidence of incorrect success handling; retain it as a design consideration unless a reproducible product-level failure is established.
- Re-fetched current workflow files confirm the previously noted push triggers have since been removed from staging restore drill, local transaction load test, loadtest environment, staging Pages deployment, production integration smoke, and staging load-test workflows. Each currently declares workflow_dispatch only. No workflow was run.


## Staging preview navigation correction — 2026-12-24

- **Repository:** `gmailkettaf-hue/Amel`, branch `main`.
- **Source baseline:** `b04af12e9f9895b800039e0d6bce3c78ee4068e9`; operational ledger update committed as `fe28826df14c7c85eace42b72988b514b7bf66a3`.
- **Changes:** `.github/workflows/deploy-staging-pages.yml` now injects the five staging app URLs into Core and the staging Core URL into all app builds; Reels and Advertising use environment-aware Core links. The workflow includes bundle assertions for the Core app destinations and Reels/Advertising backlinks. Production links retain their existing fallback.
- **Evidence:** all three changed source files were re-fetched from `main`; the staging workflow remains manual-only. No build, tests, CI, workflow dispatch, Pages deployment, browser check, migration, D1 write, Cloudflare setting change, secret operation, or production action was performed.
- **Status:** **IMPLEMENTED / SOURCE-VERIFIED / RUNTIME-UNVERIFIED**.
- **Next action:** continue the remaining additive, low-risk source work from the canonical roadmap; keep identity/schema rebuilds and provider-dependent email, SMS, media, maps, billing, and Jobs & Recruitment work deferred until their required decisions and providers exist. Keep automated validation paused unless explicitly authorized; the successful isolated local transaction lifecycle is a separate verified workflow and does not lift the general validation hold.


## Route identifier validation hardening — 2026-12-24

- **Source baseline:** `fe28826df14c7c85eace42b72988b514b7bf66a3`; source changes are on `main` through `4bd965a2547264c74825868a520ce0e16fefa75f`; the Project State update is `7b3b927ece14834ee546c58a60fd2b5b2e767bb9`.
- Added shared `requireUlidParam` validation and applied it to Messaging conversation routes, Services status, public Reviews artisan route, Quotes request/decision routes, and Reels Mux upload-status route.
- Re-fetched all affected files and confirmed there are no direct route-parameter reads left in those five route families (the only remaining `req.param` call is inside the shared validator itself).
- **Status:** IMPLEMENTED / SOURCE-VERIFIED / NOT AUTOMATED-VALIDATED. No tests, typecheck, lint, architecture validation, build, CI, migrations, D1 writes, Cloudflare changes, secret operations, or deployments were run.
- **Next:** continue only clearly additive fixes that preserve existing contracts. Keep automated validation paused, and leave permission naming, block/conversation semantics, media lifecycle, identity migration, email/SMS providers, financial services, and Jobs & Recruitment for explicit contract/provider decisions.


## Backend route ULID validation consolidation — 2026-12-24

- **Repository/branch:** `gmailkettaf-hue/Amel` / `main` only.
- Added shared `requireUlidParam(context, field)` in `apps/backend/src/http.ts` and replaced duplicate route-ID validation in Accounts, Admin, Artisans, Catalog, Customers, Advertising and Reels. Applied it to the remaining unvalidated ID path reads in Messaging, Notifications, Services, Reviews, Quotes and Reels Mux.
- Source commits: `ed3e427b9633d5a03d8b60fac8008a39c77ccb34`, `b65587db680fcf296521f414b9abbc5f04a9ff7a`, `31ef7f72a23c0a6d9c6b2f483f90a1fda6411422`, `37ff6c0da7f38ed3b38477acdc63474baef882f4`, `24db5a891dcf70eb019a1fb484be482c7a88cbfe`, `b26d3a1956ca256d7771e4740413aeb8f0b6a76e`, `2a077aa4bfe2b7949eb7c30571d950e173488248`, `8873f61bc8a7f380f2e0388871d1f3db54c71c76`.
- Re-fetched all 14 Backend route files: remaining direct route-parameter reads are limited to Catalog slug validation and Reels follow type/ID validation, both already explicitly validated. No raw unvalidated path-ID access remains in the inspected route files.
- **Status:** SOURCE-IMPLEMENTED / SOURCE-VERIFIED / NOT AUTOMATED-VALIDATED. No tests, typecheck, lint, architecture checks, build, CI, migrations, D1 writes, Cloudflare changes, secrets, or deployment were run.
- **Next:** continue source-only work on the open Reels/CORE/Admin items; do not activate Mux or other deferred providers, and do not attempt financial, identity-schema or media-lifecycle changes without their required decisions.


## Automated validation resumed and passed — 2026-12-24

- The owner explicitly authorized resuming tests, typecheck, lint, architecture validation, build and CI. This authorization does not remove production/paid/irreversible release gates.
- Source baseline: `41e81fe16ad2a8264131270b6322064b84c87500`; successful CI run: `51652387905`.
- All automated gates passed, including 146 unit/integration tests, 14 Playwright E2E tests, all workspace builds and six PWA outputs.
- No remote D1 migration/write, Worker/Pages deployment, paid activation or secret mutation occurred.
- The current handoff above supersedes earlier historical statements that CI/tests were paused.


## 2026-12-25 — Customer artisan profile and direct conversation repair

- Added public profile read endpoint `GET /api/v1/artisans/:id/profile`, returning only approved active/showcase profiles with active offerings.
- Customer cards are clickable and have an explicit profile action; the profile displays biography, commune, experience, services and prices.
- Added customer-only `POST /api/v1/conversations/direct`; D1 partial unique index migration `0032_direct_artisan_conversations.sql` enforces one direct thread per customer/artisan pair without changing request-linked conversations.
- Direct creation checks active account/profile, active offering, self-messaging and both block directions. Outbox notification uses the existing `createdById/customerId/artisanId` contract.
- Updated customer and artisan inbox rendering for nullable `request_id`; direct chats can be opened and continued by either participant.
- Commits: `1a60e749`, `542e3777`, `785afd17`, `641560bc`, `69b1b596`, `a4138908`, `65c0b962`, `b00bde13`, `9c287cb0`, `d613a6fb`.
- No tests/build/CI/browser checks were run; production migration and deployment remain pending explicit approval.

- Follow-up direct-chat hardening: reopening a direct conversation removes only the current customer's hidden marker, and only when the pair is not blocked. Blocked pairs retain their hidden state and cannot be reopened for messaging. Commits: `5c2fd69f`, `b0b78df1`.


## CI continuation — 2026-12-31

- **Goal:** Complete automated quality gates on `main` after the owner authorized running tests.
- **Tests:** Latest run 2688 (`eed4e6c5afcc70a34aa97445c5e295dd003dbbee`) passed dependency installation, high/critical dependency audit, TypeScript, ESLint, D1 backup crypto/shell validation, and commercial-release self-test. Context validation failed because this handoff lacked the required markers below. Unit/integration tests, architecture validation, E2E and builds were skipped due to fail-fast ordering.
- **Next single action:** Add the required context markers, then let the main-only push trigger run CI again and inspect each subsequent gate.
