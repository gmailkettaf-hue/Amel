# Frontend workspace boundaries

This repository uses independent Vite workspaces with a shared Core entry point.

## Application ownership

- `apps/core`: authentication/session restoration and workspace routing are coordinated by `useCoreApp`; sponsored inventory and impression tracking are isolated in `useCoreSponsoredInventory`; app discovery remains in the app configuration; `core-routing` owns path-to-workspace resolution.
- `apps/customer`: `useCustomerDashboard` coordinates the stable dashboard API; request-draft persistence, search, favorites, service actions, profile, notifications, and conversations remain in focused hooks.
- `apps/artisan`: artisan dashboard state stays in `useArtisanDashboard`; portfolio, requests, and notifications are separate screens. Portfolio previews validate same-origin and external media URLs through `safeMediaUrl` before rendering.
- `apps/admin`: admin state is composed from focused catalog, moderation, artisan-management, account, advertising, and notification hooks. Dashboard sections are separate components.
- `apps/reels`: `useReelsDashboard` owns feed pagination, engagement, comments, uploads, and library actions; `App` composes the feed and library UI. Reels media uses the shared `safeMediaUrl` policy. `apps/community` also validates post media through the same policy while retaining its independent API boundary.
- `apps/advertising`: standalone workspace; `useAdvertisingWorkspace` coordinates data and selection while `useAdvertisingCampaignActions` owns campaign and creative mutations. `apps/community` remains a standalone workspace with its own API and UI boundaries.
- `apps/backend`: domain modules own their routes, services, and repositories; cross-module imports must use public module entry points.
- `shared/ui`: `runAction` owns the common mutation busy/error lifecycle and stale-screen guard across Admin, Customer, Artisan, Advertising, Reels, and Community; `safeHttpUrl` validates external HTTP(S) destinations; `safeMediaUrl` separately validates absolute HTTP(S) media and safe same-origin relative media paths, including traversal and protocol-relative path rejection.
- Authentication API requests use a same-origin Pages Function proxy in all seven frontends. The Worker issues an HttpOnly refresh cookie; access tokens remain in memory, and the independent Community API continues to use bearer authentication without cross-origin cookies.

## Change rules

1. Keep UI composition separate from data fetching, mutation, and session lifecycle.
2. Keep each screen/section focused on one user task.
3. Preserve API contracts, role enforcement on the server, and existing route URLs during frontend refactors.
4. Prefer existing shared packages; do not add runtime dependencies for structural refactors.
5. Keep media and large user assets out of JavaScript bundles; load them through existing public/media paths and lazy UI boundaries.
6. Add focused tests for extracted state/action hooks and retain app-level integration coverage.
7. Keep the Core TypeScript project file list synchronized with source files imported across workspace boundaries.

This document describes current module boundaries; it is not a claim that every frontend file has reached its final target size.

## Verification

Run `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm build` from the repository root before merging a structural refactor. The GitHub Actions workflow remains the authoritative full verification, including end-to-end tests and bundle budgets.
