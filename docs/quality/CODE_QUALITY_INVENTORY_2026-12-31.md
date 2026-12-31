# AMAL Code Quality Inventory — 2026-12-31

**Status:** Stage 1 — inventory and baseline completed (source/document inspection only).
**Repository:** `gmailkettaf-hue/Amel`
**Branch:** `main`
**Baseline HEAD:** `2cf8c3b1322793e4e871180e2e76ac8514478d3c`
**Parent source baseline:** `60b9b3dfe7954b56232a2e82d278af3df4c43b35`
**Scope:** Read-only inventory for the ten-stage code-quality plan. No application source, configuration, workflows, infrastructure, database, or secrets changed.
**Checks:** No tests, typecheck, lint, architecture validation, build, E2E, or CI were run or triggered.

## 1. Repository baseline

- Default branch is `main`; latest commit at inventory time is the baseline SHA above.
- Repository tree: 866 entries, 713 blobs; recursive tree was not truncated.
- Source inventory (TypeScript/TSX/JavaScript/JSX/CSS/SQL): 477 files.
- Documentation, scripts, and workflow inventory: 120 files; 25 GitHub Actions workflow files.
- Workspace layout includes seven frontend packages: Core, Customer, Artisan, Admin, Reels, Advertising, Community; the main Backend; a separate Community Backend; and shared packages.
- Frontend source file counts: Admin 40, Advertising 20, Artisan 32, Community 17, Core 28, Customer 54, Reels 25. Main Backend 199. Shared packages: auth 1, errors 1, events 1, logging 2, schemas 8, UI 20.
- Root quality commands are declared in `package.json`: `test`, `typecheck`, `lint`, `validate:arch`, `build`, and `test:e2e`. These are inventory facts, not execution results.
- All seven frontend package manifests declare app-level `test`, `typecheck`, and `build` scripts.

## 2. Hooks and test inventory

- 38 production Hook source files were identified by filename.
- Each of the 38 currently has a directly corresponding `.test.ts` or `.test.tsx` file: 38/38 file-pair presence.
- 98 test/spec files exist across the repository.
- Test/spec file counts by frontend directory: Admin 10, Advertising 3, Artisan 9, Community 5, Core 4, Customer 16, Reels 7. These are file counts only; they do not establish behavioral completeness, coverage, or passing status.

## 3. Existing implementation relevant to the nine work items

### Authentication and session transport
- `shared/ui/src/session.ts` uses `credentials: "include"` for refresh and handoff exchange; the source comments describe refresh credentials as HttpOnly cookies.
- `apps/backend/src/modules/accounts/refresh-cookie.ts` creates and clears `amal_refresh` with HttpOnly, Path, Max-Age and SameSite=Lax; Secure is applied for staging/production.
- `apps/backend/src/modules/accounts/accounts.routes.ts` routes login, social, Firebase, handoff, refresh and logout through shared session/cookie helpers.
- `shared/ui/src/session.ts` removes the legacy refresh-token localStorage key; the current visible source does not expose a refresh-token getter to JavaScript.
- **Blocking architecture contradiction:** Constitution §5.2 still explicitly specifies no Cookies in MVP and refresh-token storage in localStorage, while current frontend/backend source uses an HttpOnly refresh cookie. The existing implementation roadmap and handoff also record this contradiction. This must be resolved by an explicit owner decision/ADR before changing or declaring the authentication transport complete.

### Shared action lifecycle
- `shared/ui/src/run-action.ts` provides a common mutation wrapper for busy/error handling, stale-session suppression, and success callbacks.
- Search results show its use across Admin, Customer, Artisan, Advertising, Reels and Community. A complete usage audit remains part of later implementation planning.

### Runtime validation and URL safety
- `shared/ui/src/session.ts` contains session parsing/validation logic.
- `shared/ui/src/safe-url.ts` exports `safeHttpUrl` and `safeMediaUrl`.
- The current codebase includes tests for safe URL handling and session behavior, but none were executed in this inventory.

### Repository decomposition
- `apps/backend/src/modules/accounts/repositories/accounts.repository.ts` is already a small facade extending `AccountsSocialRepository`; implementation is split into responsibility-specific files.
- `apps/backend/src/modules/accounts/refresh-cookie.ts` already separates cookie helpers from routes.
- `shared/ui/src/useSupportCenter.ts` and `apps/core/src/SponsoredDisplay.tsx` are recorded in the roadmap as prior extractions.

### CSS
- Shared tokens exist in `shared/ui/src/workspace.css`.
- App-specific CSS files remain across Core, Customer, Artisan, Reels and Admin. Search returned several `:root` definitions, so duplicated root-level tokens remain an audit target; exact occurrence counts are not asserted here.

### Risky patterns
- Code search surfaced type guards using `Record<string, unknown>` and some casts; this does not establish the full count of `as unknown as`.
- A search for `.catch(() => undefined)` returned a nearby but non-matching catch chain in the PWA plugin. Exact whole-repository counts for this pattern and all silent catches remain unverified.
- Code-search results are used as discovery only; they are not treated as exhaustive static-analysis output.

## 4. Large-file baseline

- The repository contains large test fixtures/specs and generated/seed SQL files; byte size alone is not a source-line-count violation.
- The existing implementation roadmap records a prior review of 52 source/script candidates and identifies `shared/ui/src/session.ts` (289 lines) and `apps/backend/src/modules/catalog/repositories/catalog.repository.ts` (290 lines) as near the 300-line ceiling at that earlier checkpoint.
- That prior review is historical evidence, not a fresh line-count measurement for every candidate at this baseline. Exact line-count reconciliation is required before any file-size refactor is planned.

## 5. Git governance and existing work

- The live branch listing contains multiple historical/task branches in addition to `main`; this inventory did not create, delete, merge, or modify any branch.
- 11 open pull requests were visible at inventory time, including workstreams touching authentication cookies, runtime session validation, URL safety, runAction, source-file size, and refactoring.
- These existing branches/PRs are recorded as pre-existing state. No branch or PR was adopted, merged, cherry-picked, or modified as part of Stage 1. Future work must remain on `main` per the current owner instruction; do not silently import old PR work.
- The `main` branch API response reports `protected: false`. This is a governance observation, not an instruction to change repository settings.
- Recent AMAL CI runs found in the Actions listing were failures on older SHAs, not on this inventory baseline. No CI result for the baseline SHA was established. No workflow was triggered.

## 6. Baseline risks and dependencies

1. **Authentication decision conflict:** Constitution §5.2 and current HttpOnly cookie source disagree. Resolve in Stage 2 design before changing auth transport.
2. **Unmerged prior work:** open PRs overlap several planned quality workstreams. Inspect current `main` only and avoid branch/PR drift.
3. **Main branch protection:** `main` reports unprotected. No governance settings were changed.
4. **Source-pattern counts:** GitHub code search is not exhaustive; exact counts for unsafe casts, silent catches, localStorage token remnants, and duplicate CSS tokens need deterministic source review.
5. **File-size evidence:** historical line counts need refreshing from current source before deciding any further decomposition.
6. **Test presence is not test success:** 38/38 Hook test files and 98 total test files indicate presence only. All checks remain deliberately unrun under the owner's explicit prohibition.

## 7. Stage 1 exit record

**Completed:** repository/HEAD baseline, source/workspace inventory, workflow and documentation inventory, Hook/test file-pair inventory, initial auth/action/validation/URL/CSS/repository decomposition map, Git branch/PR state, and risk register.

**Not performed by design:** source edits, tests, typecheck, lint, architecture validation, build, E2E, CI, deployment, Cloudflare operations, database changes, secret changes, branch creation/deletion, or PR changes.

**Next stage:** Stage 2 — security design. Its first decision artifact must reconcile the Constitution §5.2 refresh-token/localStorage rule with the existing HttpOnly cookie implementation. No authentication code is to be changed as part of this inventory.
