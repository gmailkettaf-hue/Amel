# AMAL — Stage 7: Type Safety and External Input Boundaries

- **Date:** 2026-12-31
- **Status:** Complete at source-review level.
- **Branch:** `main` only.
- **Execution constraint:** No tests, typechecks, lint, architecture validation, builds, E2E, CI, deployment, database, secrets, or infrastructure operations were run or changed.

## Changes

| File | Improvement |
|---|---|
| `apps/backend/src/modules/accounts/services/social-auth.providers.ts` | Replaced post-validation assertions for Google claims and Facebook provider payloads with reusable type guards. Strengthened RSA JWK shape checks so malformed RSA keys without modulus/exponent are not passed to WebCrypto. |
| `apps/backend/src/modules/billing/paddle.routes.ts` | Kept the existing Zod response schema and tightened checkout URL validation: HTTPS only, no embedded credentials, and Paddle-owned hostnames only. Transaction IDs are trimmed/non-empty. |
| `apps/backend/src/modules/reels/repositories/reels.repository.core.ts` | Added a focused `ReelFeedRow` type and supplied it directly to D1 `all<T>()` / `first<T>()`; removed the result-array assertion. |
| `apps/backend/src/modules/reels/reels-public.routes.ts` | Removed the last-row `Record<string, unknown>` assertion; the repository row type now carries the cursor fields. |
| `apps/backend/src/modules/advertising/advertising-tracking.routes.ts` | Applied the selected row shape at the D1 `all<T>()` boundary and removed the post-query array assertion. |
| `apps/backend/src/idempotency.ts` | Reads persisted D1 replay records as `unknown`, validates their shape and status metadata with Zod, and exposes schema-backed replay parsing plus strict 204 replay validation. |
| `apps/backend/src/modules/requests/requests.routes.ts` | Validates stored and concurrent request-creation replay bodies against the endpoint response schema. |
| `apps/backend/src/modules/quotes/quotes.routes.ts` | Validates quote submission replay DTOs and requires a valid null-body 204 replay for quote decisions. |
| `apps/backend/src/modules/messaging/messaging.routes.ts` | Validates message replay DTOs before returning a stored response. |
| `apps/backend/src/modules/services/services.routes.ts` | Requires the expected 204 status and null replay body for service status retries. |
| `apps/backend/src/modules/accounts/services/firebase-auth.service.ts` | Replaces unchecked Firebase claims/account casts with explicit type guards and rejects malformed `validSince` revocation metadata. |
| `apps/backend/src/modules/advertising/services/advertising-tracking-token.service.ts` | Parses signed tracking-token JSON as `unknown` and narrows its complete payload before returning it. |
| `apps/backend/src/modules/organizations/services/oidc.service.ts` | Rejects malformed optional audience, authorized-party, email, email-verification and display-name claim shapes before using the ID token. |
| `apps/backend/src/modules/accounts/services/social-auth.providers.ts` | Requires safe-integer time/expiry claims and bounds provider identity fields before accepting Google/Facebook identities. |

## Existing validation retained

The following boundaries already validate unknown data and were retained rather than wrapped in duplicate validation:
- Paddle webhooks use Zod schemas after signature verification.
- OIDC discovery/JWKS/token parsing uses record guards and field validation before cryptographic use.
- HTTP request bodies/query strings pass through `validateInput` and Zod `safeParse`.
- Session, customer-profile and request-draft parsing use runtime field checks.
- Notification outbox metadata/payload parsing uses `unknown` plus record guards.

Type assertions remaining after `validateInput` are downstream of the schema middleware and are not equivalent to unchecked external JSON assertions. They were not replaced with duplicate schema parsing, which would add work without improving the boundary.

## Design choice

No generic validation framework or new dependency was introduced. Existing Zod and small local type guards are sufficient. This keeps the runtime light and the boundary logic close to the data source.

## Exit decision

**Stage 7 is closed at source level.** External JSON, token payloads and persisted idempotency replay boundaries reviewed in this stage now have explicit runtime validation or direct query typing; guarded casts were retained only where validation already establishes the contract.

## Verification status

No Vitest, TypeScript, ESLint, architecture validation, build, E2E, CI or deployment was run. Runtime and compile correctness remain unverified under the owner's explicit prohibition.
