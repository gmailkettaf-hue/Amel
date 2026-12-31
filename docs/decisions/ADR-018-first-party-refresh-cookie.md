# ADR-018: First-party HttpOnly refresh-cookie authentication

- **Status:** Accepted
- **Date:** 2026-12-31
- **Scope:** Browser/PWA authentication for AMAL Pages applications and the primary Backend Worker.
- **Decision authority:** Applied using the owner's explicit engineering criteria: application lightness, maintainability, and code quality.

## Context

The previous Constitution §5.2 required a Refresh Token in localStorage and prohibited Cookies, while the implementation had already moved browser sessions to an HttpOnly cookie. The source also retained a JSON-body fallback on refresh/logout. This created two competing contracts.

The repository contains seven AMAL Pages applications. Each has a same-origin Pages Function at `functions/api/[[path]].ts` that forwards `/api/*` requests to the matching staging or production Worker. The function forwards the incoming request and returns the upstream response headers, including Set-Cookie. Browser session calls use relative API paths and credentialed same-origin requests.

## Decision

1. Keep the Access Token in application memory only; send it as a Bearer token.
2. Keep the Refresh Token as an opaque 32-byte token, store only its hash in D1, and deliver it only through the `amal_refresh` HttpOnly cookie.
3. Cookie attributes: `HttpOnly; Secure; SameSite=Lax; Path=/api/v1/accounts`; omit `Domain` so the cookie remains host-only. Use the existing 30-day lifetime.
4. Browser calls use same-origin `/api/*` Pages Functions. The Pages Function forwards to the Worker; browser code does not use the Worker origin for session refresh.
5. Require an allowed Origin for every refresh and logout request, even when the cookie is absent. Preserve the exact per-environment allowlist.
6. Remove the JSON `refreshToken` fallback from refresh/logout schemas and routes. Refresh/logout accept no token in the request body.
7. Keep rotation, single-use refresh semantics, hashed token storage, and server-side session revocation.

## Why this is the simplest maintainable option

- One browser credential transport instead of cookie-or-JSON branching.
- No persistent refresh secret readable by JavaScript.
- Reuses the existing Pages proxy pattern; no new service, library, domain, or protocol is introduced.
- Same-origin browser requests avoid dependence on third-party cookie behavior and allow `SameSite=Lax` rather than weakening to `SameSite=None`.
- One shared schema and one server-side cookie helper govern the contract.

## Compatibility

No production frontend source caller in the repository supplied a refresh token in JSON. Existing route tests were updated to send the cookie and Origin. Native/mobile clients are not present as a supported client in this repository; a future native client must receive a separately reviewed authentication contract rather than reintroducing a dual-mode browser endpoint.

## Security and operational constraints

- No wildcard CORS, no `SameSite=None`, and no browser storage for Refresh Token.
- Do not add Worker custom domains, DNS changes, or infrastructure solely for this decision; the existing Pages same-origin proxy is sufficient in source.
- No production deployment, D1 mutation, secrets change, or external service operation was performed.
- Runtime/browser behavior remains unverified because all tests and checks are prohibited during this task.

## Source changes

- `shared/schemas/src/accounts.ts`: refresh/logout schemas now accept only an empty object.
- `apps/backend/src/modules/accounts/accounts.routes.ts`: refresh/logout require allowed Origin and cookie-only token retrieval.
- `apps/backend/src/modules/accounts/__tests__/accounts.routes.test.ts`: route cases now use cookie-based rotation, logout, replay, and concurrency scenarios. Tests were not run.
- `CONSTITUTION.md` v6.19 §5.2: authoritative browser-session contract.
