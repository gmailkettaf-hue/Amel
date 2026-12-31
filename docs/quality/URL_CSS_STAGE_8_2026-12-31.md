# AMAL — Stage 8: URL and CSS Boundary Consistency

- **Date:** 2026-12-31
- **Status:** Complete at source-review level.
- **Branch:** `main` only.
- **Execution constraint:** No tests, typechecks, lint, architecture validation, builds, E2E, CI, deployment, database, secrets, or infrastructure operations were run or changed.

## URL boundary inventory

| Boundary | Current owner/policy |
|---|---|
| General external HTTP(S) links | `shared/ui/src/safe-url.ts:safeHttpUrl`; rejects non-HTTP(S), malformed URLs, control characters and embedded credentials. Used for sponsored destinations and general external URL validation. |
| Media URLs | `safeMediaUrl`; permits safe absolute HTTP(S) or root-relative paths, rejects protocol-relative paths, backslashes, encoded traversal and nested encoding. Used by Community posts, Artisan portfolio, Customer public profile and Reels feed. |
| Core sign-in redirect | `shared/ui/src/config.ts` now validates Core URL against exact production/staging Core Pages hosts; only localhost/127.0.0.1 HTTP is accepted in development. Non-root paths, query strings, fragments and non-default ports are rejected. |
| Community bearer API | `apps/community/src/communityApi.ts` now accepts only the production/staging Community Worker origins (or local HTTP in development). Invalid configured hosts fall back to the environment-matched known Worker; bearer tokens are not sent to arbitrary HTTPS origins. |
| App navigation | `shared/ui/src/navigation.ts` now uses the validated `CORE_APP_URL`; it no longer reads the raw `VITE_CORE_APP_URL` directly. Handoff destination authorization remains server-enforced by the Accounts Worker. |
| Return-to navigation | Core consumes `returnTo` and validates app host/path and HTTPS (with local development exception) before routing. It does not perform an arbitrary external redirect. |
| Community sign-in | Uses `getCoreAppUrl("core")`, so the Core destination shares the same allowlist as other app navigation. |

No media-rendering boundary found in the reviewed applications bypasses `safeMediaUrl`. Advertising and sponsored external destinations use `safeHttpUrl`. Internal workspace links remain same-origin relative paths.

## Source changes

- `shared/ui/src/config.ts`: introduced a narrow Core-origin validator for production, staging and local development.
- `apps/community/src/communityApi.ts`: constrained the bearer-token API destination to the known Community Workers and selected the staging default from the validated Core environment.
- `shared/ui/src/navigation.ts`: removed the raw environment URL fallback; the Core entry now uses the validated constant.
- `shared/ui/src/workspace.css`: centralized the global navigation palette as `--amal-nav-*` tokens.
- `shared/ui/src/navigation.ts`: navigation styles now consume the shared navigation tokens instead of repeating palette literals. The unused injected `:root` token block was removed.

## CSS token ownership

The repository has 27 CSS files. Ownership is now explicit by scope:

1. `shared/ui/src/workspace.css` owns shared UI tokens: generic color, spacing, radius, shadow and typography tokens, plus the global navigation palette.
2. Each independent app owns its local page/layout/theme CSS under its own `src/style.css` and `src/styles/` files. The same palette values may appear in multiple app bundles, but these apps are separate documents and separately deployable; their local roots do not leak across applications.
3. Shared navigation no longer injects a second unused root-level token set. It consumes the shared `--amal-nav-*` tokens.
4. App-specific layout rules were not moved into shared UI. Historical app-local roots were not bulk-deleted because several contain variables still consumed by their own stylesheet cascade; removing them by text matching would risk visual regressions and create hidden cross-app dependencies.

This keeps one documented owner per token scope without forcing all app styling into a single global theme or changing the visual design.

## Exit decision

**Stage 8 is closed at source level.** External redirects and bearer API destinations are constrained to approved origins; media and external-link boundaries use their distinct existing validators; shared navigation tokens have one owner and app-specific styles remain isolated.

## Verification status

No Vitest, TypeScript, ESLint, architecture validation, build, E2E, CI or deployment was run. Browser redirect behavior, CSS rendering and runtime behavior remain unverified under the owner's explicit prohibition.


## Follow-up hardening and final source review — 2026-12-31

The existing Stage 8 inventory was rechecked against current `main` and extended with these focused changes:

- `shared/ui/src/safe-url.ts`: both URL helpers now reject non-string runtime values before calling string methods. This keeps the shared boundary safe even when an API/DB value violates its TypeScript declaration.
- `shared/ui/src/safe-url.test.ts`: added source cases for non-string values. These tests were added but not executed.
- `apps/core/src/SponsoredDisplay.tsx`: sponsored creative content is rendered as a link only when `safeHttpUrl` returns a valid destination. Invalid/missing destinations are shown as non-clickable content and do not trigger click tracking.
- `apps/advertising/src/components/AdvertisingWorkspaceSections.tsx`: review-queue destination links are rendered only after URL validation; malformed values are shown as unavailable text.
- `apps/customer/src/ArtisanProfilePage.tsx`: external portfolio image links explicitly declare both `noopener` and `noreferrer`.

### CSS ownership re-check

- The shared navigation palette remains owned by `shared/ui/src/workspace.css` and consumed by `shared/ui/src/navigation.ts`.
- App-local `:root` declarations were reviewed in Core, Admin and Artisan. They are not identical duplicates: some retain app-specific font/background settings or variables still referenced by their own cascade. The last design tokens also intentionally override earlier palette values. Bulk deletion or moving them into shared UI would increase coupling and risk visual regressions, so no speculative consolidation was made.
- App CSS remains under each app's own `src/style.css` / `src/styles/` boundary; no app-specific layout rules were moved into shared UI.

### Final status

Stage 8 remains **closed at source-review level**, with the additional URL boundary fixes above. Files were saved on `main` and re-read after updates. No tests, typecheck, lint, architecture validation, build, E2E, CI, deployment, Cloudflare, database, or secret operation was performed. Browser behavior and CSS rendering remain unverified.
