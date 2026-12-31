# AMAL — Stage 4: Authentication and Security Source Hardening

**Date:** 2026-12-31  
**Status:** Source implementation and documentation completed; runtime verification intentionally not performed.  
**Branch:** `main` only.  
**Execution constraint:** No tests, typechecks, lint, architecture validation, builds, E2E, CI, deployment, database, secrets, or infrastructure operations were run or changed.

## Completed source change

Updated `apps/backend/src/modules/accounts/services/crypto.ts` in commit `3cd29c73ddf9ea782e28e178743114f25f1cf2ff`.

JWT verification now rejects malformed claim sets unless:
- subject is a non-empty string;
- roles are a non-empty array of non-empty strings with no duplicates;
- `exp` and `iat` are safe integers;
- token has not expired, issuance is not more than 60 seconds in the future, and expiry is later than issuance;
- `jti` is a non-empty string;
- optional `sid` is a non-empty string.

These checks align with claims emitted by the existing signer and reject structurally invalid signed tokens. This is a source-level hardening change; it has not been runtime-verified because execution of checks is prohibited.

## Security review completed

Reviewed:
- `shared/ui/src/session.ts`
- `shared/ui/src/safe-url.ts`
- `shared/ui/src/run-action.ts`
- `apps/backend/src/modules/accounts/refresh-cookie.ts`
- `apps/backend/src/modules/accounts/accounts.routes.ts`
- `apps/backend/src/modules/accounts/services/crypto.ts`
- `apps/backend/src/modules/accounts/services/accounts.service.social.ts`
- `apps/backend/src/http.ts`
- `shared/ui/src/config.ts`

Observed protections retained:
- refresh cookie is HttpOnly and scoped to the accounts API path;
- production/staging cookie issuance adds Secure;
- cookie-backed refresh/logout check request Origin;
- handoff destinations are restricted to configured HTTPS origins (with local-dev exception);
- handoff codes are opaque, hashed at rest, short-lived, origin-bound, and consumed once;
- access tokens are short-lived and signed with HS256;
- request IDs are constrained before reflection;
- error logging records request metadata and error codes, not request bodies or credentials;
- HTTP security headers and an explicit CORS allowlist are installed globally.

## Explicitly not changed

The following require owner decisions already recorded in the deferred conflict register:
- refresh-token transport and Constitution §5.2 (C-01);
- final SameSite policy and actual app/API origin topology (C-02);
- removal of refresh-token body compatibility fallback (C-03);
- CORS, routes, DNS, Worker configuration, and deployment topology.

No speculative changes were made to these contracts.

## Stage exit

The independent JWT claim-validation hardening is committed. Stage 4 as a whole is **not closed**: its authentication-contract work is blocked on C-01/C-02/C-03 owner decisions. This is not a claim of complete authentication security or runtime correctness.

## Verification

The changed file was committed to `main`. No automated checks or runtime verification were executed, in accordance with the explicit prohibition.


## Authentication contract resolution (ADR-018)

The owner-directed criteria (lightweight application, maintainability, code quality) were applied to resolve C-01/C-02/C-03. The existing first-party Pages proxy pattern was confirmed across the seven Pages applications; it forwards same-origin `/api/*` requests to the appropriate Worker and passes Set-Cookie back to the browser. This supports host-only `SameSite=Lax; Secure; HttpOnly` cookies without third-party-cookie dependence.

Source changes committed on main:
- `shared/schemas/src/accounts.ts`: refresh/logout now share the empty strict schema; JSON Refresh Token is no longer accepted.
- `apps/backend/src/modules/accounts/accounts.routes.ts`: refresh/logout always validate Origin against the allowlist and use the cookie only.
- `apps/backend/src/modules/accounts/__tests__/accounts.routes.test.ts`: cookie-based rotation, logout, replay and concurrency cases updated; not executed.
- `CONSTITUTION.md` v6.19 §5.2 and `docs/decisions/ADR-018-first-party-refresh-cookie.md`: authoritative contract.
- Deferred conflicts C-01, C-02 and C-03 marked resolved with source-level evidence.

Remaining verification limitation: no automated checks, browser tests, Pages deployment, Worker deployment, D1 operations, or live cookie-flow verification were performed. Stage 4 source scope is complete; runtime acceptance remains unverified by instruction.
