# AMAL — Stage 5: Source Decomposition and Maintainability Review

- **Date:** 2026-12-31
- **Status:** Complete at source-review level.
- **Branch:** `main` only.
- **Execution constraint:** No tests, typechecks, lint, architecture validation, builds, E2E, CI, deployment, database, secrets, or infrastructure operations were run or changed.

## Result

The Stage 3 decomposition targets were re-inspected against the current `main` tree. The planned extractions are already present from earlier source changes. The remaining target files are small, cohesive composition or feature units. No additional split was justified by a distinct responsibility boundary. Creating more files merely to reduce line counts would increase navigation and import overhead without improving maintainability or application weight.

## Planned UI targets — current source sizes

| Target | Lines |
|---|---:|
| `apps/core/src/UnifiedWorkspace.tsx` | 104 |
| `apps/core/src/OrganizationWorkspace.tsx` | 87 |
| `apps/core/src/OrganizationWorkspacePanels.tsx` | 80 |
| `apps/customer/src/screens/CustomerDashboardView.tsx` | 43 |
| `apps/customer/src/screens/CustomerHomeSections.tsx` | 36 |
| `apps/customer/src/screens/CustomerExploreSection.tsx` | 29 |
| `apps/customer/src/screens/CustomerRequestSection.tsx` | 14 |
| `apps/admin/src/screens/AdminDashboardView.tsx` | 42 |
| `apps/admin/src/screens/AdminPlatformSections.tsx` | 25 |
| `apps/admin/src/screens/AdminModerationSections.tsx` | 9 |
| `apps/admin/src/screens/AdminReelModerationSections.tsx` | 158 |
| `apps/reels/src/App.tsx` | 107 |
| `apps/community/src/App.tsx` | 35 |
| `apps/advertising/src/components/AdvertisingWorkspaceSections.tsx` | 93 |
| `apps/artisan/src/screens/ArtisanDashboardView.tsx` | 24 |

## Backend/shared source review

| File | Lines | Decision |
|---|---:|---|
| `apps/backend/src/modules/accounts/accounts.routes.ts` | 211 | Retain as the Accounts route registration unit; domain work delegates to focused services and cookie helpers. |
| `apps/backend/src/modules/catalog/repositories/catalog.repository.ts` | 290 | Retain as one Catalog repository; category/item operations share the Catalog aggregate, D1 unit-of-work and outbox behavior. Splitting only by entity would duplicate repository mechanics. |
| `shared/ui/src/session.ts` | 289 | Retain as the shared session/API client boundary; state, refresh coordination, request transport and stale-session behavior form one cohesive client contract. |
| `apps/backend/src/modules/accounts/services/social-auth.service.ts` | 251 | Retain as a focused provider-authentication service. |
| `apps/backend/src/modules/organizations/services/oidc.service.ts` | 227 | Retain as a focused OIDC protocol service. |
| `apps/backend/src/modules/billing/paddle.routes.ts` | 220 | Retain as the billing route unit; provider-specific business work remains delegated. |
| `apps/backend/src/modules/accounts/services/firebase-auth.service.ts` | 214 | Retain as a focused Firebase session service. |
| `apps/backend/src/modules/reels/r2.routes.ts` | 213 | Retain as the Reels media route unit. |

The largest inspected production TypeScript/TSX candidates are below the 300-line ceiling; the two closest files are the Catalog repository (290) and shared session client (289). The plan's major UI composition targets are now all below 160 lines.

## CSS decomposition

The repository contains 27 CSS files. The largest inspected application style files are already split into numbered stylesheets; the largest sampled numbered stylesheets were 180 lines. No stylesheet was split further because the existing chunks are already bounded and additional fragmentation would make selector ownership harder to follow.

## Boundary review

- The 14 planned UI target files and Accounts route file were checked for imports.
- Imports remain within each app's own source tree or use declared shared packages such as `@amal/ui`; no cross-app source imports were found in this target set.
- App entrypoints are thin compositions of local feature modules/components.
- No product behavior, API contract, visual design, deployment configuration or infrastructure was changed in this stage.
- Prior decomposition work recorded in `docs/amal-implementation-roadmap.md` remains the source history for extracted hooks, dashboard sections, workspace loader and shared action handling.

## Exit decision

**Stage 5 is closed.** The source structure already satisfies the planned decomposition intent for the selected targets. No arbitrary splitting was performed. This closure is based on source inspection and file-size evidence only; it is not a runtime or build verification.

## Verification status

No tests, typechecks, lint, architecture validation, builds, E2E, CI or deployment were run. Automated/runtime correctness remains unverified under the owner's explicit prohibition.


## Final-review follow-up

The Stage 10 source review found two production route files whose low line counts concealed extremely compressed one-line handlers. These were not adequately represented by the earlier file-size inventory, so they were corrected as a Stage 5 maintainability follow-up:

- `apps/backend/src/modules/quotes/quotes.routes.ts`: reformatted all three route handlers into readable, bounded blocks and restored the missing `zod` import required by the existing replay schema. Route contracts, authorization, SQL, outbox, idempotency and response behavior were preserved.
- `apps/community-backend/src/community.routes.ts`: reformatted the feed, post, reaction, comment, report and notification handlers without changing their request/response behavior.
- `apps/community-backend/src/community.auth.ts` and `apps/backend/src/modules/advertising/services/advertising-tracking-token.service.ts`: replaced post-guard record assertions with explicit type guards.

The quote route registrar is now 330 lines but remains one cohesive Quotes module with three distinct operations and shared transaction/idempotency behavior. It was not split into extra files merely to satisfy a numeric line threshold. The Community route registrar is 278 lines and remains cohesive around the Community API boundary.

This follow-up corrects the earlier inventory's undercount of source density. It is source review only; no tests or checks were run.
