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
- Product constitution: `/CONSTITUTION.md`, v6.4 at the last inspected branch snapshot.
- Admin remains a separate protected application.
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


## Verified update — 2026-12-23 (Reels public frontend)

- **Repository:** `gmailkettaf-hue/Amel`, main now at `e4f004af611fef6bd5b586a359a80b7429a15bc5` after the Reels frontend merge and this state-ledger update.
- **Merged change:** PR #27 `feat(reels): public discovery experience` merged successfully at `dca1e8f030e88384d9d04645d9e61a694f160b18`.
- **Production frontend:** Cloudflare Pages project `amal-reels`; deployment workflow run `51274184072` completed successfully, including HTTP verification of `https://amal-reels.pages.dev/` and page-title check.
- **Reels frontend behavior:** public feed is accessible without authentication; likes/comments and artisan library require sign-in. Core deployment already injects `VITE_REELS_APP_URL=https://amal-reels.pages.dev` in its build workflow, so the existing Core entry points to the independent Reels app.
- **Validation:** PR exact-head CI run `51273637624` passed typecheck, lint, architecture, unit/integration, E2E (including new Reels public-feed and gated-interaction tests), and all-workspace build. Main push CI for merge commit was started separately; verify its final status if needed.
- **Scope limits:** no backend/Worker deployment, database migration, production D1 write, secret change, paid service, or provider activation was performed for this frontend release.
- **Still blocked by the approved media decision:** real upload, file validation, transcoding, thumbnails, storage, playback, deletion/retention, processing worker, media-linked moderation/scanning. The deployed UI explicitly indicates video playback is unavailable. Do not describe Reels as commercially complete until these blockers are closed under the approved media ADR/change process.
- **Next verification:** check main push CI run `51274184044`; confirm the public feed API is reachable in production before treating populated feed content as verified. Do not infer that frontend deployment deployed backend code.


## Verified update — 2026-12-23 (Reels CORS and staging backend)

- **Main SHA:** `96eefdffb417b0e55e940d58448309a0398e8e75` at the time of this entry.
- **Reels CORS configuration:** `apps/backend/wrangler.toml` now includes `https://amal-reels.pages.dev` in both staging and production allowlists. A backend unit/integration test covers the Reels feed OPTIONS preflight.
- **Staging backend deployment:** workflow run [51275729224](https://github.com/gmailkettaf-hue/Amel/actions/runs/51275729224) succeeded for SHA `d6de0404a29a3009be6508147f2c9ca0a9bd206a`; deployed Worker `amal-backend-staging` version `6b80ed14-95ce-460f-9f90-0e23d1ed0630`. Staging health, API version and anonymous protected-route denial checks passed.
- **Live CORS verification:** workflow [51276111134](https://github.com/gmailkettaf-hue/Amel/actions/runs/51276111134) succeeded. Reels origin preflight returned HTTP 204 with the expected allow-origin header; an untrusted origin was rejected with HTTP 403.
- **Main CI:** workflow [51276111336](https://github.com/gmailkettaf-hue/Amel/actions/runs/51276111336) succeeded on SHA `96eefdffb417b0e55e940d58448309a0398e8e75`, including typecheck, lint, architecture validation, unit/integration tests, E2E and all-workspace builds.
- **Backup evidence:** staging restore drill [51275575858](https://github.com/gmailkettaf-hue/Amel/actions/runs/51275575858) and production backup restore drill [51275847859](https://github.com/gmailkettaf-hue/Amel/actions/runs/51275847859) both succeeded. The production drill restored into a disposable EU D1 target; its production-deploy job was skipped. This is restore evidence, not a production deployment.
- **Remaining performance gate:** isolated customer–artisan lifecycle load test [51275406449](https://github.com/gmailkettaf-hue/Amel/actions/runs/51275406449) failed on the `transaction_duration p(95)<5000` threshold in both attempts. Functional checks passed (19/19); measured full-flow durations were approximately 7.7 s and 5.6 s. Do not weaken the threshold to manufacture a pass; profile/optimize the lifecycle before claiming this performance gate passes.
- **Automation limitation:** the Bootstrap pnpm lockfile workflow cannot open its PR because repository Actions policy denies the workflow token permission to create pull requests. The lockfile already exists on main and normal CI installs with `--frozen-lockfile`; this automation failure did not block CI.
- **Production boundary:** production Worker was not deployed or modified. The CORS production allowlist is committed but is not active in production until a separately authorized production deployment. Do not claim production Reels API CORS is verified.
- **Media scope:** upload, processing, storage and playback remain deferred under ADR-005; no paid media service was enabled.


## Verified maintainability audit — 2026-12-23

- **Source:** live `main` tree and package manifests; audit: `docs/maintainability-hardening.md`.
- **Frontend inventory:** six packages exist: Core, Customer, Artisan, Reels, Advertising and Admin. Root scripts provide dev commands for all six.
- **Backend inventory:** 13 implemented module directories each have `module.md` and `index.ts`. Constitution §4.1 specifies 14 modules including Jobs & Recruitment; no Jobs module directory was found. Status: **PLANNED / NOT IMPLEMENTED**, not complete.
- **Frontend tests:** Customer, Artisan and Admin declare Vitest scripts; Core, Reels and Advertising did not show app-level test scripts/config in the inspected tree. This is a test-parity gap, not proof those apps are broken.
- **PWA:** Core contains manifest and service worker assets. Equivalent assets and update/rollback tests were not verified in the other five apps. Constitution §3.4 all-app silent-update requirement remains **IMPLEMENTED / NOT VERIFIED for Core; NOT IMPLEMENTED / UNKNOWN for the other apps**.
- **Docs corrected:** `docs/development.md` and `docs/frontend-development.md` now describe six apps, local commands, actual test limitations and PWA evidence boundaries.
- **New audit:** `docs/maintainability-hardening.md` records gaps, ordered work and acceptance criteria.
- **No production resources, databases, secrets, migrations or deployments were changed in this hardening pass.**
- **Next action:** run exact-HEAD CI; then implement app-level test parity and PWA update parity with per-app automated evidence. Jobs & Recruitment requires its own bounded domain design before implementation.
