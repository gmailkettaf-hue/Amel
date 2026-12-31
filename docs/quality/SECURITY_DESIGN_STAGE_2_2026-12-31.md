# AMAL Security Design — Stage 2

**Status:** Stage 2 design completed; initial decision gates were resolved and implemented at source level by ADR-018 / Stage 4. Runtime verification remains intentionally unperformed.
**Date:** 2026-12-31
**Repository baseline:** `main` at `d5e087ff6beb8f836ed32093bc087e1655ebebda` (the Stage 1 inventory commit).
**Authority:** `CONSTITUTION.md`, accepted ADR-010 and ADR-013, current source inspection, and the owner-approved ten-stage quality plan.
**Verification:** source/document inspection only. No tests, typecheck, lint, architecture validation, build, E2E, CI, deployment, database write, or secret operation was performed.

## 1. Security objective and threat model

Protect long-lived refresh credentials against JavaScript compromise, cross-site request forgery, token replay, session fixation, accidental leakage, and privilege escalation. Keep short-lived access JWTs in application memory; keep refresh credentials inaccessible to JavaScript; preserve server-side role authority and revocation.

Threats considered:
- XSS or compromised third-party/browser script attempting to exfiltrate persistent refresh credentials.
- Cross-origin or cross-site requests attempting to refresh, rotate, or revoke a victim's session.
- Replay of a stolen/rotated refresh token or a handoff code.
- Malicious or stale frontend origins.
- Client-supplied role/identity claims.
- Inconsistent cookie issuance/clearing across password, Google, Facebook, Firebase, and handoff flows.
- Accidental refresh-token exposure in JSON, logs, URLs, analytics, storage, or error reporting.

Out of scope for this stage: provider activation, live-user acceptance, production configuration, deployment, database changes, and test execution.

## 2. Verified current design facts

1. Constitution §5.2 currently says: no Cookies in MVP; Access Token in memory; Refresh Token in localStorage.
2. Current frontend `shared/ui/src/session.ts` describes refresh credentials as HttpOnly cookies, sends `credentials: "include"` for refresh and handoff exchange, and removes the legacy `amal.refresh.v1` localStorage key.
3. Current backend `apps/backend/src/modules/accounts/refresh-cookie.ts` sets `amal_refresh` with HttpOnly, Path=/api/v1/accounts, Max-Age=30 days and SameSite=Lax; Secure is added in staging/production. No Domain attribute is set (host-only cookie).
4. Current cookie reader validates token character/length format. The helper `cookieOriginAllowed` checks Origin against `CORS_ALLOWED_ORIGINS`, with local-development exceptions.
5. Current CORS middleware reflects only configured allowed origins, sets `Access-Control-Allow-Credentials: true`, allows the configured request headers/methods, and rejects OPTIONS requests from untrusted origins.
6. Current refresh and logout handlers check `cookieOriginAllowed` only when a refresh cookie is present. Both still accept a legacy `refreshToken` request-body fallback. The refresh schema therefore remains a compatibility path, not a cookie-only contract.
7. Session issuance is centralized through `sessionPayload` for password login, social login, Firebase session, handoff exchange, and refresh. This is a useful single point for cookie issuance.
8. Access JWT authentication remains Bearer-based. Backend role membership is reloaded from D1 on authenticated requests; browser-provided roles are not authoritative.
9. The existing refresh cookie currently uses SameSite=Lax. Whether this is correct depends on the actual browser-visible API origin topology. The inspected frontend uses relative `/api/v1` paths, but the complete production routing/proxy mapping was not proven by this source-only review. Do not infer that Pages and Worker origins are same-site without confirming the actual request URL.
10. ADR-013 governs Firebase email/password registration and verification. ADR-010's immutable provider identity and server-side privilege constraints remain active. Facebook remains incomplete pending configuration and live validation.

## 3. Required architecture decision: resolve Constitution conflict

**Conflict:** Constitution §5.2 and current source prescribe different refresh-token transports.

**Recommended target for the code-quality task:** adopt HttpOnly refresh-cookie transport as the intended browser architecture, because it prevents JavaScript from reading the long-lived credential. Keep the access JWT in memory and never return the refresh token in a JSON response.

**Change-control requirement:** this recommendation is a design proposal, not an approved constitutional amendment. Before Stage 4 modifies authentication code, the owner must explicitly authorize superseding the §5.2 localStorage/no-cookie rule and record the new decision in the Constitution plus a dedicated ADR. Until then:
- Do not silently rewrite §5.2.
- Do not introduce a second, competing auth transport.
- Do not claim cookie migration is fully complete or secure.
- Treat the existing source as partially implemented and runtime-unverified.

**Compatibility choice:** the legacy request-body refresh-token fallback must be retired after a documented compatibility window. The final browser contract is cookie-only. The window must be explicitly bounded and must not allow localStorage to remain a supported persistent-token store indefinitely.

## 4. Target cookie contract

### Cookie properties

- Name: `amal_refresh` (retain current name during this task to avoid needless cookie-name migration).
- Value: opaque, high-entropy refresh token only; never a JWT or user data.
- HttpOnly: required.
- Secure: required in staging and production; local HTTP development may use a clearly isolated development-only exception.
- SameSite: use Lax only when the browser-visible frontend/API relationship is same-site. If the actual API endpoint is cross-site, use SameSite=None; Secure and enforce the CSRF controls in Section 6. Do not select None merely because requests are cross-origin; origin and site are different concepts.
- Path: `/api/v1/accounts` (matches the current cookie scope and excludes unrelated endpoints).
- Domain: omit Domain; keep a host-only cookie. Do not widen it to all Pages/Worker subdomains.
- Max-Age: align with the server session lifetime (currently 30 days); cookie expiry is not a substitute for server-side expiry/revocation.
- Clear: logout and invalid-session cleanup must emit the same name, Path, Domain policy, Secure and SameSite attributes with Max-Age=0.

Do not add a `__Host-` prefix unless the cookie is changed to Path=/ and the Secure/host-prefix requirements are satisfied in every supported environment. That is a separate cookie-scope decision, not a cosmetic rename.

### Transport

- Access token: memory only; Authorization Bearer header.
- Refresh token: cookie only in the final browser contract; never localStorage/sessionStorage/IndexedDB, URL, logs, analytics, or JSON.
- Browser refresh/logout requests: `credentials: "include"`.
- All cookie-setting responses: `Cache-Control: no-store`; never cache authenticated session responses.
- Refresh rotation: consume/revoke the old refresh token and issue the replacement in the same successful response. A replayed/revoked token must fail closed.
- Logout: revoke the server-side session first, then clear the cookie. Clearing the browser cookie alone is not revocation.
- Refresh failure: do not erase the session on transient network/5xx failures; clear local access state only for definitive invalid/revoked/expired session outcomes.

## 5. Authentication flow matrix

Every flow that creates or renews an Amal session must use the same server session issuance helper and produce the same response contract: access token + token type + expiry + validated user summary, with refresh token set only as HttpOnly cookie.

| Flow | Current source entry | Required cookie behavior | Required protections |
|---|---|---|---|
| Password login | POST /accounts/login | Set/rotate cookie via sessionPayload | Validate browser Origin/CSRF; server-side credential validation; rate limit |
| Google sign-in | POST /accounts/social after nonce | Set/rotate cookie via sessionPayload | Verify signature, issuer, audience, expiry, verified email, nonce; consume challenge once |
| Facebook sign-in | POST /accounts/social after nonce | Same centralized issuance; do not call provider operational until configured | Meta server-side token/app/user validation; one-time challenge; provider remains gated |
| Firebase Email/Password | POST /accounts/firebase/session | Set/rotate cookie via sessionPayload | Verify signature, issuer, audience, expiry, auth time, verified email, account status and revocation; new account gets customer role only |
| Handoff exchange | POST /accounts/handoff/exchange | Set/rotate cookie via sessionPayload | Exact allowlisted Origin/target origin; one-time, short-lived, hashed handoff code; no code in logs |
| Refresh | POST /accounts/refresh | Read cookie, rotate it, return access session only | Origin + CSRF checks; replay/revocation handling; cookie-only final contract |
| Logout | POST /accounts/logout | Revoke session and clear cookie | Origin + CSRF checks; idempotent logout behavior |

The social nonce issuance endpoint does not itself issue a session cookie, but it must retain strict Origin/CORS checks and provider-scoped one-time challenge semantics.

No client-supplied role may grant artisan/admin/super_admin. Existing server-assigned roles must be preserved only through the approved account-linking rules. Owner bootstrap remains a separate protected server-side workflow.

## 6. CSRF and Origin defense

SameSite is defense in depth, not the only CSRF control. The backend must enforce a browser-request contract on every endpoint that sets, rotates, exchanges, or clears an authentication cookie.

Required controls:
1. Validate the exact `Origin` against the environment-specific allowlist. Compare parsed/normalized origins, not suffixes or substring matches. Reject `null`, malformed, unlisted, or missing Origin for browser cookie-auth flows.
2. Add a required non-simple custom request header, proposed name `X-AMAL-CSRF: 1`, to browser auth mutations that issue or consume cookies. The CORS allowlist must include it. A hostile site cannot set this header without a successful preflight.
3. Require JSON content type for these browser mutation endpoints; reject form-compatible content types.
4. Inspect Fetch Metadata (`Sec-Fetch-Site`) as an additional signal: reject `cross-site`; allow `same-origin` and explicitly allowlisted `same-site` only where the configured origin relationship is intentional. Do not rely on Fetch Metadata alone.
5. Apply these checks to login, social session exchange, Firebase session, handoff exchange, refresh, and logout. Protecting refresh/logout alone leaves login/session-fixation CSRF paths open.
6. Keep CORS exact-origin allowlisting with credentials. Never use wildcard `Access-Control-Allow-Origin: *` with credentials.
7. Requests without Origin may be permitted only for explicitly identified non-browser/test clients under a separate contract; never silently treat missing Origin as trusted in staging/production.
8. Log rejected CSRF/origin attempts using request ID and reason category only; never log cookies, refresh tokens, access tokens, Firebase ID tokens, provider tokens, or handoff codes.

The proposed fixed custom header is a CSRF signal, not a secret token. The security property comes from browser-enforced preflight plus strict Origin validation and content-type restrictions. If a future architecture requires non-browser cookie clients, define a separate authentication/CSRF contract rather than weakening browser checks.

## 7. CORS and origin topology

- Maintain one exact allowlist per environment; do not derive trust from `*.pages.dev`, suffix matching, or arbitrary subdomains.
- Credentialed requests require an exact reflected allowed Origin and `Access-Control-Allow-Credentials: true`.
- Include `X-AMAL-CSRF` in allowed headers; keep Authorization, Content-Type, Idempotency-Key and X-Request-Id only where needed.
- OPTIONS must reject unknown origins and return no credential permission for them.
- Keep `Vary: Origin`.
- Confirm the browser-visible API URL for Core and all apps. Record scheme, host, port, path, and whether it is same-origin, same-site cross-origin, or cross-site. This determines SameSite behavior.
- Preferred deployment topology: use a stable first-party API hostname under the same registrable site as the AMAL frontend origins, with TLS and exact CORS origins. If the current Worker URL is cross-site (for example, a workers.dev origin against pages.dev), do not assume SameSite=Lax cookies will be sent on fetch; either establish a same-site API route or explicitly use SameSite=None; Secure plus the full CSRF policy.
- Do not change DNS, Worker routes, Pages routes, CORS environment variables, or deployments as part of this design stage.

## 8. Session lifecycle and edge cases

- New login/session: issue opaque refresh token, persist only its hash server-side, set cookie, return access JWT.
- Refresh: validate Origin/CSRF, parse cookie, verify hash/session expiry/revocation, atomically rotate old token, set new cookie, return access JWT.
- Concurrent refresh: define one deterministic behavior. Preferred: only one rotation wins; a losing concurrent request must not revoke the newly rotated session or overwrite a newer cookie. Frontend should single-flight refresh per tab and handle stale responses.
- Replay: a previously consumed refresh token must fail. Record a redacted security event; do not reveal whether a particular user exists.
- Expiry/revocation/account suspension: reject refresh, clear cookie, clear in-memory access token, require re-authentication.
- Transient network/5xx: preserve recoverable local UI state and do not falsely mark the session revoked.
- Logout: revoke server record; clear cookie with matching attributes; clear in-memory token and app-local session state. A second logout should remain harmless.
- Multiple tabs: document that access tokens are per-tab memory and refresh rotation may race across tabs. Before implementation, choose either BroadcastChannel coordination or server-side bounded rotation grace semantics; do not implement an unreviewed grace window that enables replay.
- Handoff: code remains short-lived, single-use, origin-bound, hashed at rest, excluded from logs and removed from browser URL immediately after capture. Handoff code exchange must not accept a refresh token in URL/query.
- Clock skew: use server time for session expiry; client expiry is display/refresh scheduling guidance only.

## 9. Data, privacy, and operational constraints

- Do not store raw refresh tokens in D1; persist only cryptographic hashes and minimal session metadata.
- Do not add cookie Domain broadening or cross-app shared cookies without a documented need.
- Do not put auth values in analytics, logs, exception messages, traces, or support screenshots.
- Do not expose Firebase/provider secrets in frontend bundles.
- Keep server-side session revocation and role checks authoritative.
- Do not change existing migrations or remote D1 during this task unless a separate, explicitly approved schema change is proven necessary. The target design should use existing session records if their current shape supports it.
- Production deployment, secret changes, provider activation and remote migrations remain separately gated.

## 10. Stage 4 implementation sequence (dependency order)

1. Obtain explicit approval to supersede Constitution §5.2 and record the accepted decision/ADR. Without this, do not change auth transport.
2. Map the exact browser-visible API origin for Core, Customer, Artisan, Admin, Reels, Advertising and Community in dev/staging/production; classify same-origin/same-site/cross-site.
3. Finalize cookie SameSite/Secure/Path/Domain values from that map; define a development-only local behavior.
4. Implement shared Origin + CSRF + Fetch Metadata enforcement for all browser auth mutation routes.
5. Update CORS allowed headers and verify exact-origin behavior in source configuration (verification execution remains held).
6. Make session issuance/refresh/logout cookie-only; remove request-body refresh-token fallback after the approved compatibility boundary.
7. Confirm every session-issuing flow uses the same helper and never returns refreshToken in JSON.
8. Ensure no-store response policy and identical cookie clearing attributes.
9. Update frontend fetch wrapper to send credentials and the CSRF header on the required auth mutation endpoints; keep access JWT in memory only.
10. Update tests alongside implementation, but do not execute them until the owner lifts the global test hold in Stage 10.

## 11. Rollback and failure handling

- Roll back as one coordinated frontend/backend contract change; never roll back only one side of the cookie/CSRF contract.
- Keep the previous source commit available for code rollback; do not restore localStorage refresh persistence as an unreviewed emergency workaround.
- If cookie delivery fails because of SameSite/domain/origin mismatch, fail closed and preserve diagnostic request IDs; do not weaken CORS or CSRF checks to make the symptom disappear.
- If rollback is required, return to the last explicitly approved auth contract and document the security trade-off. No production rollback/deployment is authorized by this design document.

## 12. Acceptance criteria for Stage 4

- No refresh token in localStorage, sessionStorage, IndexedDB, JSON responses, URLs, logs, or analytics.
- Refresh cookie is HttpOnly, Secure in staging/production, host-only, correctly scoped, and has SameSite chosen from proven origin topology.
- Every cookie-issuing/rotating/clearing auth endpoint rejects untrusted/missing browser Origin and requests without the required CSRF header.
- Exact credentialed CORS allowlist; no wildcard credentials.
- All six/seven frontend app flows (as currently implemented) work through the shared Core auth model and permitted handoff without leaking refresh tokens.
- Refresh rotation/replay, logout, expiry, suspension, concurrent refresh and stale response behavior have explicit expected outcomes.
- No role escalation from client claims.
- Tests are added for each flow and negative CSRF/CORS/replay cases; execution remains deferred to Stage 10.
- No deployment, remote D1 mutation, secret change or provider activation occurs without separate approval.

## 13. Stage 2 exit record

**Completed:** current auth transport inspection; Constitution/ADR conflict analysis; threat model; target cookie contract; full auth-flow matrix; CSRF/Origin/Fetch Metadata policy; CORS and origin-topology requirements; session lifecycle/concurrency policy; data/privacy constraints; Stage 4 implementation order; rollback strategy; and acceptance criteria.

**Decision not silently made at the time of this design:** the proposed HttpOnly-cookie target required the owner's explicit constitutional/ADR approval because the then-current §5.2 contradicted it. The API origin topology also had to be confirmed before choosing Lax versus None. Both gates were subsequently resolved in Section 14.

**Not performed:** source changes, tests, typecheck, lint, architecture validation, build, E2E, CI, deployment, D1 mutation, secret changes, DNS/routes/CORS environment changes, or provider activation.

**Next stage:** Stage 3 — detailed architecture and file-level implementation plan. Stage 3 must carry these two gates forward and must not modify authentication until the decision is approved.


## 14. Resolution update — 31 December 2026

The earlier decision gates in Sections 3, 7 and 10 were resolved after the owner supplied the controlling engineering criteria: application lightness, maintainability and code quality.

- **C-01:** the browser contract is Access Token in memory and Refresh Token in a host-only HttpOnly Cookie; JSON/localStorage refresh transport is not supported.
- **C-02:** source inspection confirmed same-origin `/api/*` Pages Functions in all seven Pages apps. The Pages Function forwards the request to the environment-matched Worker and returns Set-Cookie to the browser. `SameSite=Lax; Secure` is retained; no third-party cookie dependency or new domain is required.
- **C-03:** the JSON body fallback was removed. Refresh/logout require an allowed Origin and read the cookie only.
- **Authority:** `CONSTITUTION.md` v6.19 §5.2 and `docs/decisions/ADR-018-first-party-refresh-cookie.md`.
- **Implementation evidence:** `docs/quality/SECURITY_HARDENING_STAGE_4_2026-12-31.md`.

The original threat model, CSRF considerations, session lifecycle and acceptance criteria remain applicable. The earlier "decision not silently made" paragraphs describe the state at the time of Stage 2 and are superseded by this dated resolution. No provider was activated, no secret or DNS/Worker route was changed, and no deployment or runtime verification was performed.
