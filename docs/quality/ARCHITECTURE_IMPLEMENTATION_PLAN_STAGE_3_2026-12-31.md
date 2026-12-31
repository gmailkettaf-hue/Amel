# AMAL — Stage 3 Architecture and File-Level Change Plan

**Stage:** 3 of 10 — Architecture and implementation plan
**Status:** Completed as a source-grounded plan; no implementation changes made in this stage.
**Date:** 2026-12-31
**Base:** `main` after the Stage 2 design and deferred-conflict register commits.
**Constraints:** main only; no branches/PRs; no tests or automated checks; no deployment, infrastructure, D1, secrets, provider activation, or production operations.

## 1. Architectural baseline

AMAL is a modular monolith backend with independent frontend applications in one monorepo. The source confirms the following structure:

- Primary backend composition root: `apps/backend/src/index.ts`. It registers Accounts, Catalog, Customers, Artisans, Reels, Advertising, Requests, Quotes, Services, Reviews, Messaging, Support, Notifications, Admin, Organizations and Billing routes.
- Community has its own frontend and backend package: `apps/community` and `apps/community-backend`.
- Frontend applications: Core, Customer, Artisan, Admin, Reels, Advertising and Community.
- Shared frontend primitives: `shared/ui/src`, including session, auth, navigation, URL safety, action lifecycle and roles.
- Backend business modules own their repositories/services and tables; module documentation prohibits cross-module repository access.
- Core is an entry/authentication and presentation surface, not the owner of the other apps' business rules.
- Reels and Advertising are independent modules with a documented contract discrepancy recorded in the deferred conflict register.

The implementation plan preserves the modular monolith and app independence. It does not create a combined app, duplicate business logic in Core, or introduce an AI/MCP layer.

## 2. Non-negotiable dependency rules

1. **Composition root only:** route registration and platform middleware are assembled in backend `index.ts`; business rules stay inside their owning module.
2. **Module ownership:** a module may call another module only through its documented public exports/contracts. It must not import another module's repositories, service internals or tables.
3. **Accounts as identity authority:** Accounts owns users, credentials/provider identities, sessions, roles and blocks. Other modules consume its public auth guard/identity contract; they do not maintain competing identity stores.
4. **Admin as orchestration, not data ownership:** Admin may coordinate authorized operations through owning module APIs; it must not become a second owner of business data.
5. **Core as shell:** Core routes/displays/hosts shared entry capabilities. It must not absorb Customer, Artisan, Reels, Advertising or Community business logic.
6. **Shared UI is infrastructure:** `@amal/ui` may contain generic auth/session/navigation/error/URL/action primitives. It must not contain domain-specific customer/artisan/reels/advertising rules.
7. **Community boundary:** Community-specific data and rules remain in Community. Its separate backend boundary must not be bypassed by direct reads/writes from the primary backend.
8. **No new dependencies without necessity:** prefer existing platform primitives and explicit module contracts over introducing libraries, event buses or generalized frameworks.
9. **Preserve public contracts:** API response shapes, permission ordering, URL paths and app entry routes are compatibility surfaces. Change them only with a documented migration.
10. **No hidden coupling:** cross-app redirects/handoff targets must be explicit, exact-origin validated and documented.

## 3. Dependency map

```text
Browser apps
  Core ─────── shared/ui (session, auth, navigation, safe-url, run-action)
   │                    │
   ├── Customer ────────┤
   ├── Artisan ─────────┤
   ├── Admin ───────────┤
   ├── Reels ───────────┤
   ├── Advertising ─────┤
   └── Community ───────┘
            │
            ├── Primary API: apps/backend
            │      ├── Accounts (identity/session authority)
            │      ├── Domain modules (Catalog, Customers, Artisans,
            │      │   Requests, Quotes, Services, Reviews, Messaging,
            │      │   Reels, Advertising, Notifications, Admin, etc.)
            │      └── composition root / middleware / scheduled jobs
            │
            └── Community API: apps/community-backend
                   └── Community-owned domain and persistence
```

This is a logical dependency map, not a deployment topology. Browser-visible API traffic uses the verified same-origin Pages proxy; the environment-matched Worker origin remains server-side.

## 4. Work packages and source targets

### WP-0 — Protect repository and change boundaries

**Targets:** `CONSTITUTION.md`, `docs/quality/CODE_QUALITY_INVENTORY_2026-12-31.md`, this plan.

- Use only the existing `main` branch.
- Keep each change set focused and traceable to one work package.
- Do not create branches or PRs.
- Do not run automated checks under the current prohibition.
- Do not deploy or change external resources.
- Update documentation only when it records an implemented fact or an explicitly pending decision.

**Exit evidence:** commit history and source diff identify exactly which package changed and why.

### WP-1 — Authentication and session security (Stage 4)

**Primary targets:**
- `apps/backend/src/modules/accounts/refresh-cookie.ts`
- `apps/backend/src/modules/accounts/accounts.routes.ts`
- `apps/backend/src/modules/accounts/schema.ts`
- `apps/backend/src/modules/accounts/auth.guard.ts`
- `apps/backend/src/modules/accounts/services/accounts.service.auth.ts`
- `apps/backend/src/modules/accounts/services/crypto.ts`
- `shared/ui/src/session.ts`
- `shared/ui/src/auth.ts`
- `shared/ui/src/config.ts`
- `apps/backend/src/http.ts`
- `apps/backend/src/index.ts`
- `apps/backend/src/modules/accounts/module.md`

**Order:**
1. Resolved C-01/C-02/C-03 using the owner-directed criteria and recorded the decision in Constitution/ADR.
2. Confirm the same-origin Pages API proxy topology per app/environment before selecting SameSite.
3. Enforce Origin on every refresh/logout request and preserve the exact environment allowlist.
4. Centralize cookie issuance/clearing and session response behavior.
5. Align password, Google, Facebook, Firebase and handoff issuance flows.
6. Define refresh rotation, replay, concurrency and logout semantics.
7. Align frontend credential handling and in-memory access token lifecycle.
8. Update module/ADR documentation to match the approved implementation.

**Completed:** items 1–8 are implemented at source/document level by ADR-018 and the Stage 4 report; runtime verification remains unperformed.

**Boundary respected:** no provider activation, secrets, DNS/routes, deployment or remote D1 changes. Authentication source changes were made only after the owner supplied the decision criteria and ADR-018 recorded the resulting contract.

### WP-2 — Large-file decomposition (Stage 5)

**Targets selected from current source tree:**
- `apps/backend/src/modules/accounts/accounts.routes.ts` (route orchestration; keep route definitions readable and delegate domain work to services).
- `apps/core/src/UnifiedWorkspace.tsx`, `apps/core/src/OrganizationWorkspace.tsx`, `apps/core/src/OrganizationWorkspacePanels.tsx`.
- `apps/customer/src/screens/CustomerDashboardView.tsx`, `CustomerHomeSections.tsx`, `CustomerExploreSection.tsx`, `CustomerRequestSection.tsx`.
- `apps/artisan/src/screens/ArtisanDashboardView.tsx` and large screen components.
- `apps/admin/src/screens/AdminDashboardView.tsx`, `AdminPlatformSections.tsx`, `AdminModerationSections.tsx`, `AdminReelModerationSections.tsx`.
- `apps/reels/src/App.tsx` and `apps/community/src/App.tsx`.
- `apps/advertising/src/components/AdvertisingWorkspaceSections.tsx`.
- CSS entry files and numbered style files under app `src/styles/`.

**Method:**
- First capture file size/line count and responsibility map from source.
- Extract by cohesive responsibility (view, hook/controller, domain-specific component, types) rather than arbitrary line thresholds.
- Keep each app's public entry and route contract stable.
- Avoid creating generic abstractions for one-off UI.
- Keep state ownership close to the screen/feature that uses it.
- Do not change visual design or product behavior as a side effect of decomposition.

**Exit evidence:** each extracted file has one clear responsibility; imports remain within app/shared contracts; original entry point is a thin composition layer.

### WP-3 — Async lifecycle consistency (Stage 6)

**Primary targets:**
- `shared/ui/src/run-action.ts`
- Existing app hooks: `apps/customer/src/useCustomer*.ts`, `apps/artisan/src/useArtisan*.ts`, `apps/admin/src/useAdmin*.ts`, `apps/reels/src/useReels*.ts`, `apps/advertising/src/useAdvertising*.ts`, `apps/community/src/useCommunity*.ts`.
- Shared session lifecycle in `shared/ui/src/session.ts`.

**Method:**
- Establish one documented contract for busy state, error state, success callback, cancellation/stale-screen protection and retry behavior.
- Use the existing `runAction` helper where the lifecycle genuinely matches; do not force read queries into a mutation helper.
- Keep query loading, pagination, optimistic updates and mutation state distinct.
- Ensure stale responses cannot overwrite newer screen state.
- Avoid swallowing errors with empty catch handlers unless the failure is intentionally best-effort and explicitly documented.
- Ensure logout/session invalidation is consistent across apps.

**Exit evidence:** app hooks use consistent lifecycle patterns without introducing global mutable state or coupling unrelated features.

### WP-4 — Type safety and input boundaries (Stage 7)

**Primary targets:**
- `apps/backend/src/http.ts` validation middleware.
- Each module's `schema.ts` / `*.schemas.ts`, route handlers, repository/service types.
- `shared/ui/src/session.ts`, app `types.ts` files and API response parsing.
- Search hotspots identified by the inventory for unsafe casts and unknown conversions.

**Method:**
- Replace unchecked external-data assumptions with schema-backed parsing at API boundaries.
- Keep inferred types sourced from Zod schemas where practical.
- Reduce `as unknown as` only after proving the actual runtime shape.
- Keep database row types separate from public API DTOs.
- Validate environment/config values at startup or at the boundary where they are consumed.
- Avoid broad generic types that hide domain distinctions.

**Exit evidence:** external input and response shapes are explicit; casts are justified/narrow; no cross-module type imports bypass public contracts.

### WP-5 — URL and CSS boundary consistency (Stage 8)

**Primary targets:**
- `shared/ui/src/safe-url.ts`
- Call sites that render media, links, redirects, provider callback URLs or handoff destinations.
- `apps/*/src/style.css`, `apps/*/src/styles/*.css`, `shared/ui/src/workspace.css`.

**Method:**
- Route untrusted HTTP/media URLs through the appropriate existing safe URL helper.
- Keep navigation destinations distinct from media sources; do not treat all URL schemes as interchangeable.
- Ensure redirects use explicit allowed destinations/origins and never trust arbitrary returnTo URLs.
- Inventory duplicate global CSS roots/tokens before consolidation.
- Consolidate only genuinely shared design tokens; keep app-specific layout styles in each app.
- Preserve RTL, responsive behavior and existing visual hierarchy.

**Exit evidence:** URL policy is explicit at all external rendering/redirect boundaries; global tokens have one documented owner; app CSS remains isolated.

### WP-6 — Test source quality and coverage review (Stage 9; execution prohibited)

**Targets:** existing test files under app/module `__tests__`, `*.test.*`, `*.spec.*`; root scripts and test configuration only if a source defect is identified.

- Review whether critical paths have direct tests, especially session lifecycle, permissions, ownership, URL safety, async stale response handling and module boundaries.
- Add or correct test source only when it directly protects an implemented contract.
- Do not weaken assertions, delete tests to obtain a green result, or convert meaningful assertions to snapshots without rationale.
- Do not execute Vitest, typecheck, lint, architecture validation, build, E2E or CI under the active prohibition.

**Exit evidence:** test source maps to critical behaviors; execution status is explicitly reported as not run.

### WP-7 — Source-only final review (Stage 10; execution prohibited)

- Review final diff and commit sequence against the approved work packages.
- Re-check module ownership, import direction, public contracts, security boundaries and documentation consistency.
- Confirm no test/build/CI/deploy/DB/secret/provider operation was performed.
- Record unresolved conflicts in the separate deferred-conflict register.
- Report verified code changes separately from unverified runtime behavior.
- Do not claim a 10/10 quality score or runtime success without evidence.

## 5. Cross-cutting module ownership map

| Area | Owner | Allowed consumers | Prohibited coupling |
|---|---|---|---|
| Identity, roles, sessions, blocks | Accounts | All authenticated modules/apps via public auth contract | Direct access to Accounts repositories/services |
| Artisan professional profile | Artisans | Customer, Reels and Admin through public contracts | Other modules writing artisan tables |
| Reels content/feed/moderation | Reels | Reels app, Admin via public routes/metrics | Reels reading Advertising tables or owning jobs |
| Campaigns, inventory, tracking | Advertising | Core; other surfaces only if separately approved | Frontend campaign rules or direct table access |
| Requests/quotes/services/reviews | Owning backend module each | Apps through API/public exports | Cross-module table writes |
| Community posts/comments/reports | Community | Community app and authorized moderation boundary | Bypassing Community backend ownership |
| Navigation/session primitives | shared/ui | Frontend apps | Business-domain rules in shared package |
| App routing/presentation | Core | All app entry points | Owning other apps' domain logic |

## 6. Execution order and dependencies

| Stage | Work package | Depends on | Must not do |
|---|---|---|---|
| 4 | Auth/security implementation | Stage 2 design; ADR-018; same-origin Pages proxy map | No guessed cookie policy or provider activation |
| 5 | Large-file decomposition | Baseline file responsibility map | No behavior redesign |
| 6 | Async lifecycle | Stage 5 stable component boundaries; shared action contract | No forced abstraction |
| 7 | Types and validation | Stable module boundaries and schemas | No blanket casts or API drift |
| 8 | URL/CSS consistency | URL inventory and CSS token map | No unsafe redirects or cross-app style leakage |
| 9 | Test source review | Stable behavior and types | No test execution |
| 10 | Source-only final review | All prior work packages | No checks/build/CI under current prohibition |

Security-critical defects discovered during later source work must be recorded and fixed only within the applicable approved work package; do not jump between stages or make unrelated edits.

## 7. Completion definition for Stage 3

- The current architecture and composition roots are documented.
- Module and frontend dependency rules are explicit.
- Each remaining implementation stage has target files, change order, boundaries and exit evidence.
- Security and product conflicts are isolated in the separate deferred register.
- No code, runtime configuration, database, deployment or secret was changed.
- No automated checks were executed.

**Stage 3 exit:** satisfied by this document and the separately committed deferred-conflict register. Stage 4 has since been completed at source/document level; see ADR-018 and the Stage 4 report. Runtime verification remains unperformed.
