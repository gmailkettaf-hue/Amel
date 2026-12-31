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
