# AMAL — Canonical Project State

**Purpose:** Durable navigation index and verified-state ledger for every AI-assisted session.
**Last reviewed:** 2026-12-22
**State type:** Snapshot; re-verify all live/runtime facts before acting.

> This file prevents context loss; it is not a substitute for inspecting code, GitHub, Cloudflare, or test results. If a fact is stale or conflicts with live evidence, update it with a dated note.

## 1. Identity and invariants

- Repository: `gmailkettaf-hue/Amel`.
- Main branch: `main`.
- Current documentation work branch: `docs/final-platform-reels-ads`.
- Current PR: [#12](https://github.com/gmailkettaf-hue/Amel/pull/12), open and unmerged at last verification; verify again before work.
- Product constitution: `/CONSTITUTION.md`, v6.12 on `chore/remove-brain-mcp-v1`; verify branch/PR status before relying on it.
- AMAL CORE is presentation/navigation only; no AMAL BRAIN or MCP layer exists in AMAL v1. Backend modules communicate through public TypeScript APIs and direct in-process calls; existing Events/Outbox serve asynchronous workflows only. Admin remains a separate protected application.
- Customer and artisan are one intended user application with role-adaptive experiences; do not claim this exists until code and E2E evidence prove it.
- Customer experience target: Instagram-inspired. Artisan experience target: Facebook-inspired. Preserve Amal branding; do not copy proprietary assets/code.
- Reels, commercial advertising, and recruitment are core final-product scope, not optional omissions.
- No production writes/deployments, destructive schema changes, paid provisioning, or secret rotation without the applicable explicit authorization and release gates.
- Never touch the unrelated Cloudflare Worker `amel`.

## 2. Repository and environment map (verify before use)

| Resource | Known identifier | Safety |
|---|---|---|
| Cloudflare account | `3e3f3fe47b0837f5da6be119ea53b3a2` | Verify from provider; identifier recorded in prior session context |
| D1 staging | `amal-staging` / `b6870cc2-4bb6-407e-a38b-01bd36b8ee3d` | Staging only |
| D1 production | `amal-production` / `3393dfa5-40e4-4fed-8e8c-54deeeff8472` | Never use for tests |
| D1 isolated load test | `amal-loadtest-2026` / `279051cc-e08b-4bc3-8107-156fa5ee103e` | Isolated tests only |
| Worker staging | `amal-backend-staging` | Verify exact environment and version |
| Worker production | `amal-backend` | Production change requires release gates |
| Unrelated Worker | `amel` | **Do not touch** |
| Pages customer | `amal-customer.pages.dev` | Existing deployment/rollback target |
| Pages artisan | `amal-artisan.pages.dev` | Existing deployment/rollback target |
| Pages admin | `amal-admin.pages.dev` | Separate protected admin app |

**Correction note:** The Cloudflare account ID above must be rechecked against the Cloudflare account before any action; if it does not match, stop. Historical deployment IDs and Worker versions are intentionally not repeated here as current status because they may be stale.

## 3. Verified repository/product observations at last inspection

- PR #12 metadata was read on 2026-12-22: open, not merged, mergeable; head branch `docs/final-platform-reels-ads`; head SHA `5f76cebb485a413cbc322975547cbee0015eea8d`; base `main` at `7a61dad836d7cbe679d11d49d5838fed92f06d1a`. Recheck before relying on these values.
- PR #12 initially changed `CONSTITUTION.md` and the safe-repair design files; context-control files and CI validation were added afterward. Recheck the live changed-file list before review.
- `docs/architecture/safe-repair-blueprint.md` is explicitly a design/plan, not an implementation or release approval.
- Blueprint observations: separate customer/artisan/admin React/Vite apps; Hono modular Worker; D1 environments; Cron-inline outbox model in ADR-003; media upload/R2 strategy deferred in ADR-005; production OTP provider remains a release blocker under ADR-002.
- Blueprint requires additive migrations, disposable restore rehearsal, exact-SHA promotion, fail-closed authorization, and reversible frontend/Worker rollout.
- A prior CI run `50968586337` on an earlier code state was reported successful with TypeScript/lint/architecture, backend 55 tests, frontend 49 tests, E2E 8 tests and builds. This is historical evidence only; do not present it as current branch CI.
- Prior staging read-only load tests are historical and do not prove transactional capacity or production capacity.

## 4. Current blockers / explicit unknowns

- **OTP:** No production OTP provider integration was evidenced in the inspected blueprint. Keep public self-service registration closed until an Algeria-capable provider and abuse controls are implemented and verified.
- **Unified frontend:** product decision is approved; actual one-app convergence remains unverified.
- **Media/Reels:** storage, upload, transcoding, moderation and deletion architecture needs an approved ADR before implementation.
- **Backups:** a design/previous drills do not prove recoverability for a new release SHA; verify exact-SHA backup and disposable restore evidence.
- **Observability:** historical note says external log sink/alerts were not configured; verify current account state before claiming.
- **Production status:** no current production health/deployment assertion is made by this file.

## 5. Context-control implementation status\n\n- `docs/operations/AI_WORK_PROTOCOL.md`, `PROJECT_STATE.md`, `DECISION_LOG.md`, and `SESSION_HANDOFF.md` define the persistent context process.\n- `scripts/validate-context.mjs` checks required context files and mandatory sections, including the session-start checklist.\n- `.github/workflows/ci.yml` invokes the validator before architecture validation.\n- **Status:** implementation committed to this PR branch. Run `51031960774` failed at lint due to undeclared Node globals in the validator; fixed in `efc876b63a6380f5e5d02fa975e73cc58b4f647a`. Exact-head CI run `51033696944` completed successfully on `078e8e76b13ba0debdd66ba17cf7779bef26ead2`: typecheck, lint, backup/shell validation, context validation, architecture validation, unit/integration tests, E2E and builds all passed. This is PR CI only, not deployment evidence.\n\n## 6. Canonical navigation

- Product/architecture rules: `CONSTITUTION.md`.
- Safe repair design: `docs/architecture/safe-repair-blueprint.md`.
- Safe repair flow: `docs/architecture/safe-repair-flow.mmd`.
- Mandatory session start: `docs/operations/START_HERE.md`.
- AI work rules: `docs/operations/AI_WORK_PROTOCOL.md`.
- Decision history: `docs/operations/DECISION_LOG.md`.
- Session continuity: `docs/operations/SESSION_HANDOFF.md`.

## 7. Workstream order

1. W0 read-only freeze/baseline and evidence capture.
2. W1 environment, UUID, commit and deployment safety.
3. W2 migration compatibility, backup restore and recovery proof.
4. W3 backend correctness, authorization and idempotency.
5. W4 scheduled jobs, outbox, retention and event replay.
6. W5 OTP/account lifecycle; no public registration until provider gate passes.
7. W6 unified user shell and customer/artisan UX parity; preserve rollback apps.
8. W7 media/Reels, commercial ads, jobs as separate governed domains.
9. W8 observability, realistic transactional performance and operational readiness.

Do not parallelize dependent workstreams. Reorder only with documented dependency evidence.

## 8. State update rule

Update this ledger whenever a material fact changes. Include:
- date/time;
- source (path, PR, commit, workflow run, provider response);
- old state → new state;
- verification label;
- next required verification.

Never overwrite uncertainty with an assumption. Keep historical evidence clearly labeled historical.


## 9. Reels workstream — 2026-12-22

- **Constitution:** v6.6 on branch feat/reels-foundation-v6.6. This branch is based on the PR #12 product-direction branch and must remain stacked until its base is integrated or the PR base is deliberately retargeted.
- **Verified baseline:** the inspected backend registers Accounts, Catalog, Customers, Artisans, Requests, Quotes, Services, Reviews, Messaging, Notifications, and Admin; no Reels module is registered.
- **Verified baseline:** migrations 0001–0014 contain no Reels migration; scripts/table-ownership.json contains no Reels-owned tables.
- **Verified baseline:** existing public contracts include Accounts identity lookup, Artisans profile/offerings lookup, and Catalog category/search. Reels must consume public contracts rather than foreign-table SQL.
- **Added:** apps/backend/src/modules/reels/module.md defines ownership, public API status, dependencies, MCP boundary, provisional events, and test/DoD requirements.
- **Added:** pure Reels policy service, stable public index exports, and focused tests for publication transitions, configurable free publishing, distribution eligibility, and owner-library retention. Test execution remains unverified.
- **Added:** docs/reels/implementation-plan.md records the staged Reels workstream and Phase 0 findings.
- **Not implemented:** no Reels runtime routes, schema, migration, media pipeline, feed, UI, MCP server/tools, or deployment were added in this phase.
- **Safety:** no database, Cloudflare resource, secret, paid service, or production deployment was changed.
- **Next action:** inspect exact auth, artisan public identity, moderation, migration, frontend, and test contracts, then implement the smallest additive Reels vertical slice with tests.


## 10. Reels workstream update — 2026-12-22

- **Branch:** feat/reels-foundation-v6.6; PR #14 remains draft/open and stacked on the product-direction branch.
- **Added after initial foundation:** additive migration `apps/backend/migrations/0015_reels.sql`; `reels` table ownership in `scripts/table-ownership.json`; `ReelsRepository` and `ReelsService`; public index exports for the service and repository types.
- **Persistence boundary:** D1 stores metadata and an opaque media asset reference only. No media bytes, R2 binding, upload route, paid service, or Cloudflare resource was activated.
- **Concurrency rule:** free active Reel creation uses a conditional INSERT with the configured per-artisan limit in the same statement; no hard-coded unique index blocks future policy changes.
- **Not yet implemented:** HTTP routes/auth integration, current professional-status verification, upload/scanning/processing, feed/read model, interactions, moderation workflow integration, frontend, MCP tools, and runtime tests.
- **Verification:** GitHub file writes succeeded. Tests/typecheck/lint/build have not yet been confirmed for the new head; do not claim them as passed.


## 11. Reels product-slice update — 2026-12-22

- Branch `feat/reels-foundation-v6.6`, PR #14. Reverify the live head before continuing.
- Added migration 0016 with Reels-owned feed/read model, engagement counters, likes/views, comments, publisher follows and reports; all new tables are registered to Reels ownership.
- Registered HTTP endpoints for public feed/details/comments, artisan draft/library/delete, likes/views/comments/reports/follows, and admin pending-review decisions.
- Added an independent `apps/reels` workspace shell and root `dev:reels` script. It is not a complete video client: it currently shows a clear media-unavailable placeholder because there is no upload/processing/playback provider.
- Reels routes recheck active account status and current account role membership for artisan/admin operations. The current Artisans schema does not define professional approval/suspension, so no such state is claimed.
- Media upload/validation/transcoding/storage/playback/deletion/retention, trusted processing transitions, full report triage/audit, MCP transport/tools, and production-ready UX remain blockers.
- No migration was applied, no Cloudflare resources/R2/paid services were provisioned, no secrets changed, and no deployment occurred.
- A small SQLite in-memory smoke check exercised the new table shape and interaction insert. It is not a D1 Workers integration test. GitHub returned no workflow runs or status checks for the latest head at last verification; no typecheck/lint/build pass is claimed.

## 12. Reels verification update — 2026-12-22

- Latest branch head: `d7a08ec31c67b23cb234f846bfdac2249f678cd1` on `feat/reels-foundation-v6.6`; PR #14 remains open, Draft, unmerged, and mergeable.
- Correctness fixes: client cannot choose `isFree`; the free-active-slot SQL excludes Reels whose distribution has expired; comment UI now matches the API response fields.
- Exact-head GitHub Actions run `51108254836` (run 474) passed: install, typecheck, lint, D1 backup/shell checks, context validation, architecture validation, unit/integration tests with coverage, Playwright setup, E2E, and all-workspace build.
- Remaining product blockers: real media upload/validation/scanning/transcoding/thumbnails/storage/playback/deletion/retention and trusted processing worker; complete report triage/audit; MCP transport/tools; finished vertical video UI and accessibility/UX verification.
- Safety: no migrations applied to D1, no R2 or paid resources provisioned, no secrets or deployments changed, no merge.

## 13. Media-provider decision — Constitution 6.7
- User explicitly decided not to use or connect any paid media provider during current development.
- Provider choice, integration, paid resources, credentials, and activation are deferred until commercial launch and require explicit approval of cost.
- Keep Reels media contracts provider-neutral. Do not provision Stream/R2 or add provider-specific bindings/SDKs/credentials now.
- No real upload/processing/playback is claimed until a provider is approved and activated. Test doubles must remain isolated and visibly non-production.


## Moderation follow-up — 2026-12-22
- Added additive migration 0017 for a Reels-owned moderation audit trail.
- Added protected admin report queue, report status review actions, and audit retrieval.
- Moved pending-Reel queue reads into the Reels repository; routes no longer issue direct SQL for that queue.
- Added schema tests for allowed moderation statuses. Exact-head CI evidence is still pending.
- No migration was applied to D1; no media provider, paid resource, secret, or deployment was changed.


## MCP follow-up — 2026-12-22
- Implemented stateless MCP JSON-RPC HTTP transport and a narrow Reels tool catalog.
- Added feed, public detail, owner library, and read-only tools, with server-side input validation and active artisan checks for owner operations.
- Added contract tests for supported protocol versions and tool exposure.
- Exact-head CI is required before treating this commit as verified.


MCP safety refinement: the initial MCP tool set is read-only (feed, public detail, and authenticated artisan library). Draft creation was deliberately withheld because the existing draft mutation does not yet have a proven idempotency contract. The endpoint validates JSON content negotiation and JSON-RPC request IDs; no MCP write operation is exposed.


## Latest Reels status — 2026-12-22
- Latest implementation commit: `0756c6aa35e0f59515a799834f1cf05f15d488a5` on `feat/reels-foundation-v6.6`; PR #14 remains Draft/open/unmerged.
- Moderation report queue and audit trail are implemented; migration 0017 is additive and remains unapplied.
- Initial stateless MCP JSON-RPC HTTP endpoint is implemented at `/api/v1/mcp/reels`, with bearer authentication, active-account checks, protocol-version negotiation, JSON content negotiation, and read-only feed/detail/artisan-library tools.
- Mutation tools are intentionally withheld until an idempotency contract exists. No database access is exposed through MCP.
- CI run 506 (`51135291890`) was queued for exact-head verification at the time of this update. The previous MCP run failed TypeScript due to a malformed tool-array closing brace; that syntax error was fixed in `0756c6a`. Do not claim exact-head CI success until run 506 completes.
- Remaining blockers: approved media provider and complete media pipeline (deferred by decision), real processing worker, media-linked moderation, final vertical video frontend/admin UX, and MCP official-client interoperability coverage.
- No migration execution, paid provider, Cloudflare resource, secret, deployment, or PR merge occurred.


## 14. AMAL BRAIN workstream — 2026-12-22

- Branch: `feat/amal-brain-foundation-v1`, created from the verified Reels 6.7 head `b81156e1a3c14d23d2ed8aa1e9b6ffbf1f1ca788`.
- Constitution updated to 6.8 to separate BRAIN (MCP coordinator) from CORE (presentation/navigation). DISPLAY remains deferred.
- Added backend Brain module with a stateless MCP Streamable HTTP client, configured-server gateway, tool discovery and invocation routes, and focused unit tests.
- BRAIN forwards the caller bearer token; target MCP servers retain responsibility for authorization and business rules. Endpoints must be HTTPS and are deployment-configured, never caller-controlled.
- No endpoint is configured, no model provider/API key is connected, and no paid service or Cloudflare resource is provisioned.
- Exact-head GitHub Actions run 51142483211 passed on 700fa56e7bbf448f9ad50f77bfb99b83c588252d: typecheck, lint, backup/shell checks, context validation, architecture validation, unit/integration tests with coverage, E2E, and all-workspace build. PR #16 remains Draft/open/unmerged; no deployment or endpoint configuration.


## 2026-12-22 — Current implementation checkpoint (supersedes older snapshots above)

- Re-verified open Draft PRs: #14 Reels (head `0668f773d2a14a5e0fd64df119bd200c15215db2`), #15 Core (head `b0598b99ddede86cf0290bdce8a5983db91785d9`), and #16 Brain (latest head `d83c89f6ed12bdb2ea737cd541b7c3b33c43205e`). None is merged.
- PR #14 exact-head CI run `51141597379` passed on its recorded head; Reels remains blocked from production by the deliberately deferred media pipeline and final vertical-video UX.
- PR #15 exact-head CI run `51138750567` passed on its recorded head; the approved 60/40 launcher remains presentation/navigation-only. Final landing-page journey is intentionally undecided.
- PR #16 adds MCP redirect rejection and JSON-RPC response-ID matching with tests. Constitution advanced to v6.9: AMAL v1 uses no AI model, AI agent, model provider, or model API key. BRAIN is deterministic application code and MCP coordination only.
- Exact-head CI for Brain head `d83c89f6ed12bdb2ea737cd541b7c3b33c43205e` is queued as run `51153277762`; do not claim it passed until completed.
- No MCP endpoint is configured; no app-to-app live MCP integration is active. No paid service, production resource, secret, migration, or deployment was changed.
- PR #12 and PR #13 remain open documentation/product-direction dependencies; do not merge or retarget stacked PRs without reviewing their current base/head state.


## 2026-12-22 — Core home-page direction (Constitution 6.10)

- User approved a single vertically scrollable AMAL CORE home page; do not introduce a second home page.
- The first viewport retains the approved 60% advertising / 40% application-entry composition.
- Future presentation sections may be appended below it, with progressive/on-demand loading and separated components.
- CORE remains presentation/navigation only and must not absorb business logic or data ownership from independent applications.
- Constitution `CONSTITUTION.md` advanced to 6.10 in the Brain branch. Commit: `5aa69f8e271e7df40e67aad86b2d0cefdb259ad5`.
- PR #16 remains Draft/open/unmerged. The Constitution commit triggers/needs exact-head CI; do not claim validation until GitHub Actions reports completion.

## 2026-12-22 — Independent frontend architecture (Constitution 6.11)

- Constitution advanced to **6.11**; decision #33 establishes one independently buildable/testable/deployable/removable frontend project per Customer, Artisan, Reels, Advertising, and Admin.
- Added `docs/decisions/ADR-007-independent-frontend-applications.md` with trade-offs, lifecycle, navigation, memory caveats, shared-package boundaries, removal semantics, CI requirements, and rollback.
- CORE remains a separate presentation/navigation app. It opens the selected app by full-page navigation in the same browser tab; it does not load sibling app bundles or embed them through iframe/runtime federation.
- The frontend projects remain in the existing pnpm Monorepo, not separate Git repositories by default. Each has its own package/build/test/deploy boundary. Backend Worker/D1 architecture is unchanged.
- Removing a frontend removes its deployment and CORE entry only; backend modules/data are retained unless separately approved.
- Inventory on `feat/amal-brain-foundation-v1`: frontend packages exist for `customer`, `artisan`, `reels`, and `admin`; CORE is on PR #15's branch; an Advertising frontend package was not found on this branch. Do not claim all target frontends are implemented.
- No frontend packages were moved/deleted, no deployment or resource changed, and no production action occurred. This commit records the target architecture only.


## 2026-12-22 — Remove Brain and MCP (Constitution 6.12)

- User approved removing AMAL BRAIN and MCP because they add a coordination/protocol layer without a current need in the Modular Monolith.
- New branch: chore/remove-brain-mcp-v1, created from PR #16 head c0c22f61aed7b8b6b2af3f1940c79cb4f8a011b4 so the approved independent-frontend decision and existing Reels/Core work remain in history.
- Constitution advanced from 6.11 to 6.12. Decision D-015 supersedes historical D-011 (MCP) and D-013 (Brain); neither historical entry was erased.
- Removed Brain routes/client/module/tests and Reels MCP route/tests. Removed registration and REELS_MCP_URL binding. Reels business API, service/repository, data, migrations, and frontend are retained.
- Updated Reels module and implementation documentation to remove MCP as a release requirement.
- CI verification for the cleanup branch is pending. No merge, production deployment, migration execution, secret change, paid service, or Cloudflare resource change occurred.
