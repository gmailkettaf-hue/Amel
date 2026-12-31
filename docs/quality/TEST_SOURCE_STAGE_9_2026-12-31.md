# AMAL — Stage 9: Test Source Quality and Coverage Review

- **Date:** 2026-12-31
- **Status:** Complete at test-source level only.
- **Branch:** `main` only.
- **Critical restriction:** No test or check was executed. Vitest, TypeScript, ESLint, architecture validation, Build, E2E, CI and deployment remain prohibited.

## Test inventory

The current repository tree contains **100 test/spec files** (98 in the initial inventory plus two focused tests added in this stage).

| Area | Files |
|---|---:|
| Admin | 10 |
| Advertising | 3 |
| Artisan | 9 |
| Backend | 28 |
| Community Backend | 1 |
| Community | 6 |
| Core | 4 |
| Customer | 16 |
| Reels | 7 |
| Shared | 8 |
| Scripts and E2E | 8 |
| **Total** | **100** |

## Critical behavior coverage map

| Critical behavior | Existing source coverage |
|---|---|
| Session parsing and legacy refresh-token stripping | `shared/ui/src/session.test.ts` |
| Shared mutation lifecycle, failures and stale-session suppression | `shared/ui/src/run-action.test.ts` |
| Safe HTTP/media URLs, traversal and encoded separators | `shared/ui/src/safe-url.test.ts` |
| Core redirect-origin allowlist | Added `shared/ui/src/config.test.ts` |
| Community bearer API host allowlist | Added `apps/community/src/communityApi.test.ts` |
| Cookie refresh/logout, handoff binding, CORS and concurrent rotation | `apps/backend/src/modules/accounts/__tests__/accounts.routes.test.ts` |
| JWT/password/opaque-token behavior | `apps/backend/src/modules/accounts/__tests__/crypto.test.ts` |
| Google/Facebook identity validation | Accounts route tests include valid Google and Facebook flows and malformed credential rejection |
| Paddle authentication, idempotency, staging endpoint and checkout URL validation | `apps/backend/src/modules/billing/paddle.routes.test.ts` |
| Reels policy, ownership and route/service behavior | Reels policy, route and service test files |
| Stale async responses and reset behavior | Customer dashboard lifecycle, Customer conversations, Artisan messaging, Artisan public profile and Core organization workspace tests |
| Module import boundaries | `scripts/module-boundaries.test.ts` |
| Browser smoke and app workflows | Existing E2E specs under `tests/e2e/` (source only; not executed) |

## Test-source changes made

1. Accounts route tests now explicitly reject JSON-body Refresh Token fallback and reject refresh/logout requests without an allowed Origin in production mode.
2. Paddle route tests now cover rejection of a checkout URL outside the approved HTTPS Paddle host set.
3. Core organization workspace tests now cover a pending create operation becoming stale after the user switches organizations; the newer selection and form draft must remain unchanged.
4. Added direct tests for the Core origin allowlist and Community API origin allowlist.
5. Test mocks touched during Stage 6 now retain the real shared `runAction` implementation and mock only the API/session boundaries.

Assertions were not weakened, tests were not deleted, and no behavior was converted to snapshots.

## Remaining limitations

- Social-provider malformed-shape handling is covered by existing route validation flows, but dedicated table-driven tests for every malformed Google JWK/claim and Facebook profile field are not yet exhaustive.
- No runtime coverage percentage can be reported because coverage was not collected.
- No claim is made that any test currently passes.

## Exit decision

**Stage 9 is closed at source level.** The test inventory and critical behavior map are documented, targeted gaps introduced by the recent changes have test source, and the explicit execution prohibition has been respected.

## Verification status

Repository-tree snapshot: `fe37dbf27ba81d0d995581eebf60fe6ac8366205`. It contains 100 test/spec files plus 3 load-test scripts (103 paths matching the broad filename scan); the 3 load scripts are not counted as test/spec files. Area totals above reconcile to the 100 test/spec files. No test, typecheck, lint, build, architecture validation, E2E or CI workflow was run.
