# AMAL — Session Handoff

> Restart point for the next AI session. Verify repository HEAD and refresh live facts before continuing.

## Current handoff

- **Recorded:** 2026-12-22.
- **Repository:** gmailkettaf-hue/Amel.
- **Branch:** chore/remove-brain-mcp-v1.
- **Base:** feat/reels-foundation-v6.6 (PR #14 branch). This cleanup PR is stacked on the Reels work; merge order and base must be rechecked before merge.
- **Goal:** remove AMAL BRAIN and MCP from AMAL v1 while preserving the modular-monolith boundaries and existing Reels product work.
- **Constitution:** v6.12. Decision D-015 supersedes D-011 and D-013; historical decisions remain documented.
- **Removed:** Brain module/routes/client/tests, Reels MCP endpoint/tests, MCP route registration, and Brain-specific environment binding on the superseded Brain branch.
- **Retained:** Reels business HTTP API, services, repositories, migrations, table ownership, frontend, CORE presentation/navigation rules, and ADR-007 independent frontend architecture.
- **Communication model:** direct in-process calls through module public TypeScript APIs; existing Events/Outbox for genuinely asynchronous workflows. No central coordinator, MCP, duplicate REST layer, or new event bus.
- **Validation:** exact-head CI for this cleanup branch is pending. Do not use the earlier successful PR #16 CI as evidence for this changed head.
- **Safety:** no PR merge, production deployment, D1 migration execution, secret change, paid service, or Cloudflare resource change.
- **Next action:** inspect PR #17 and its exact-head CI, fix any failures, then keep it Draft until reviewed. PR #16 is superseded and should remain closed.

## History

### 2026-12-22 — Context-control system initiated

- User explicitly authorized beginning implementation of the persistent context solution.
- PR #12 was verified open/unmerged; current product direction remains Constitution v6.4.
- Context files, a Node-based required-section validator, a mandatory session-start checklist, and a CI step were committed additively; automated execution for the latest HEAD remains unverified until its matching workflow run passes.


### 2026-12-22 — Reels product-slice extension

- PR #14 remains draft/open on `feat/reels-foundation-v6.6`.
- Added additive migration 0016 for feed/read model, likes/views, comments, follows and reports; registered table ownership.
- Added backend Reels routes and registered them in the Worker composition root. Protected operations recheck active account status and current role membership.
- Added `apps/reels` workspace shell, workspace script, TypeScript project reference and lockfile importer. The UI intentionally does not pretend to play videos: media upload, processing and delivery are still absent.
- **Still blocking completion:** approved media ADR/provider and full media pipeline; trusted processing worker; full moderation report triage/audit; real MCP transport/tools; E2E and current CI evidence.
- **Validation:** a small SQLite in-memory smoke check exercised the new table shape and an interaction insert. No D1 Workers suite, typecheck, lint, architecture validation or build pass is claimed; GitHub returned no current workflow runs/status checks.
- **Safety:** no migration execution against staging/production, no Cloudflare/R2/paid resource provisioning, no secrets changes, no deployments, and no merge.

### 2026-12-22 — Reels correctness and CI verification

- Current verified head at this checkpoint: `d7a08ec31c67b23cb234f846bfdac2249f678cd1`; PR #14 remains Draft/open and unmerged.
- Client-controlled `isFree` was removed from the draft schema; the server determines free classification. The free-active-slot count now ignores expired distributions. Reels comment UI was aligned with the API response.
- CI run `51108254836` (run 474) passed the complete configured pipeline: typecheck, lint, backup/shell checks, context validator, architecture validator, unit/integration tests with coverage, Playwright browser setup, E2E, and all-workspace build.
- Do not infer production readiness from CI. Media pipeline and provider approval, trusted processing lifecycle, complete report triage/audit, MCP transport/tools, and a real vertical video client remain unfinished.
- No D1 migration was executed; no R2/paid resource, secret, production Worker, or deployment was touched. PR #14 remains Draft pending those release gates.

### 2026-12-22 — Reels media provider decision (Constitution 6.7)
- User decision: no paid media service is to be used or connected during current development; choose, connect, and activate a provider only at commercial launch after explicit cost approval.
- Keep media contracts provider-neutral. No Stream/R2 bindings, SDKs, buckets, credentials, upload URLs, or paid resources now.
- Do not claim real upload, processing, or playback. Test doubles must remain isolated from user-facing published content.


## Moderation follow-up — 2026-12-22
- Added additive migration 0017 for a Reels-owned moderation audit trail.
- Added protected admin report queue, report status review actions, and audit retrieval.
- Moved pending-Reel queue reads into the Reels repository; routes no longer issue direct SQL for that queue.
- Added schema tests for allowed moderation statuses. Exact-head CI evidence is still pending.
- No migration was applied to D1; no media provider, paid resource, secret, or deployment was changed.


Exact-head verification note: the moderation follow-up is committed at `992f3e57aee7598917806090c7d586294a935b66`; no CI run has yet been returned for this commit. Do not infer validation from the earlier successful run.


## MCP follow-up — 2026-12-22
- Implemented stateless MCP JSON-RPC HTTP transport and a narrow Reels tool catalog.
- Added feed, public detail, owner library, and read-only tools, with server-side input validation and active artisan checks for owner operations.
- Added contract tests for supported protocol versions and tool exposure.
- Exact-head CI is required before treating this commit as verified.


MCP safety refinement: the initial MCP tool set is read-only (feed, public detail, and authenticated artisan library). Draft creation was deliberately withheld because the existing draft mutation does not yet have a proven idempotency contract. The endpoint validates JSON content negotiation and JSON-RPC request IDs; no MCP write operation is exposed.


### Latest Reels handoff — 2026-12-22
- Latest implementation commit: `0756c6aa35e0f59515a799834f1cf05f15d488a5`.
- Initial MCP endpoint and read-only tools are implemented and registered in the Worker composition root. Bearer authentication, active-account checks, protocol-version negotiation, and request content negotiation are enforced.
- Run 502 failed at TypeScript on an extra opening brace in the MCP tool catalog; fixed in commit `0756c6a`. Run 506 (`51135291890`) is queued for exact-head CI verification. Wait for it; inspect and fix any remaining failures before proceeding.
- Reels media remains intentionally unavailable until a provider is approved at commercial launch. Migration 0017 remains unapplied. No paid services, production resources, secrets, deployments, or merges were touched.


### AMAL BRAIN handoff — 2026-12-22

- New branch `feat/amal-brain-foundation-v1`, latest verified code head `700fa56e7bbf448f9ad50f77bfb99b83c588252d`, based on Reels branch head `b81156e1a3c14d23d2ed8aa1e9b6ffbf1f1ca788`.
- Constitution is now 6.8 on this branch. CORE is the UI/launcher; BRAIN is the MCP coordination layer; DISPLAY remains deferred.
- Brain endpoints: `GET /api/v1/brain/tools`, `POST /api/v1/brain/tools/call`. Optional `REELS_MCP_URL` is not configured by this change.
- No model provider, paid API, deployment, secret, database migration, or Cloudflare resource was changed.
- Exact-head CI run `51142483211` passed on the recorded commit; re-run CI for any subsequent code change.


### 2026-12-22 — Deterministic Brain and MCP transport hardening

- User explicitly rejected AI integration as unnecessary complexity. Constitution is now v6.9: no AI models, AI agents, model providers, or model API keys in AMAL v1.
- MCP client rejects HTTP redirects and fails closed when a JSON-RPC response ID does not match its request. Focused tests were added.
- PR #14 and #15 descriptions were refreshed with exact-head CI evidence. PR #16 description records the latest transport hardening and no-AI decision.
- Latest Brain branch head: `d83c89f6ed12bdb2ea737cd541b7c3b33c43205e`; exact-head CI run `51153277762` is queued. No merge, deployment, paid service, migration, secret, or production resource change.


### 2026-12-22 — Single scrollable AMAL CORE home (Constitution 6.10)

- User approved one vertically scrollable Core home page instead of a second home page.
- Keep the approved 60/40 first-screen composition; add future presentation sections below it as needed.
- Use progressive/on-demand loading and component separation; do not load heavy media or all future sections at initial startup.
- CORE remains presentation/navigation only. Specialized operations and business logic stay in their owning independent apps.
- Constitution updated to v6.10 in commit `5aa69f8e271e7df40e67aad86b2d0cefdb259ad5`. Exact-head CI must be checked before reporting validation.

### 2026-12-22 — Independent frontend projects (Constitution 6.11)

- User requested deeper architecture research and accepted the recommendation: each of Customer, Artisan, Reels, Advertising, and Admin owns a separate frontend project/package that can be built, tested, deployed, disabled, and removed independently.
- Constitution advanced to 6.11; decision #33 added. ADR: `docs/decisions/ADR-007-independent-frontend-applications.md`.
- Keep the existing pnpm Monorepo; do not create separate Git repositories by default. Each frontend gets its own source, package manifest, build/test config, deploy output, URL, and CI/deploy boundary.
- CORE remains a lightweight separate entry/presentation app. Selecting an app performs full-page navigation in the same tab. Do not embed app runtimes via iframe/Module Federation or import source from sibling frontends. This unloads the previous document/JS heap for reclamation, but browser caches/service workers may remain.
- Shared UI/design packages are optional build-time dependencies only; do not share business logic or runtime state. Backend authorization remains authoritative.
- Removing a frontend does not remove its backend module, data, migrations, or API. Those require a separate reviewed decision.
- Current tree inventory on Brain branch: `apps/customer`, `apps/artisan`, `apps/reels`, and `apps/admin` have frontends; CORE is tracked in PR #15's branch; `apps/advertising` was not present. This is an architecture target, not implementation completion.
- No frontend code was reorganized, no migrations/resources/deployments changed, and no PR merged. Verify exact-head CI after the documentation commits.

### 2026-12-22 — AMAL v1 architecture simplification (Constitution 6.12)

- User approved removing AMAL BRAIN and MCP from v1; D-015 supersedes the earlier Brain/MCP decisions while preserving history.
- PR #17 (`chore/remove-brain-mcp-v1`) is stacked on PR #14 and must be evaluated after its base is stable.
- Exact-head CI run 51160411751 failed only at durable project context validation because this file lacked the required markers below. Typecheck and lint passed; downstream architecture, test, E2E, and build steps were skipped.
- The approved communication model is direct in-process module APIs plus existing Events/Outbox for genuinely asynchronous work. Do not restore Brain, MCP, duplicate REST, or a new event bus.
- No merges, deployments, D1 migration execution, secrets, paid services, or Cloudflare resource changes.

Tests: Exact-head GitHub Actions must pass context validation, architecture validation, unit/integration tests, E2E, and all-workspace build before merge readiness is claimed.

Next single action: rerun CI for the updated PR #17 head, inspect all results, and repair any remaining failures before considering merge.
