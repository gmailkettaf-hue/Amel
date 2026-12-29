# Launch hardening execution plan

**Base:** `main` at `39037cfddd2c20d14068299cf296acdf5f4c14b2`  
**Branch:** `hardening/launch-readiness-report`  
**Scope:** report sections 1–3 only; no production deployment, no production D1 migration, no new paid service, no enterprise tenant model, no OIDC/SAML/SCIM, no billing/work orders, no Jobs & Recruitment.

## Governing decisions checked

- `CONSTITUTION.md` is authoritative. Preserve the current Modular Monolith, backend-owned authorization, six-app product architecture and independent Community Worker/D1.
- `ADR-002-otp-provider.md`: no SMS provider selected; production OTP must fail closed.
- `ADR-007-independent-frontend-applications.md` and `ADR-008-unified-amal-spa.md`: preserve the accepted SPA decision and lazy loading; no broad UI rewrite.
- `ADR-010-google-facebook-auth.md` as amended by `ADR-013-firebase-email-password-auth.md`: Firebase Email/Password public signup with verification/reset, Google sign-in retained, Facebook incomplete, no phone OTP/SMS.
- `docs/roadmaps/ENTERPRISE_READINESS.md`: tenant isolation and enterprise identity are pilot-gated, not part of this launch-hardening work.
- `docs/commercial-launch-gates.md`: production remains blocked pending separate owner approval and external/legal gates.

## File-by-file plan

| Package | Files | Reason | Main risks | Required verification |
|---|---|---|---|---|
| 1. Edge abuse controls | Cloudflare account plan and Rate Limiting product pricing first; then only `apps/backend/wrangler.toml` and auth route middleware if confirmed included at no additional charge | Protect login, social nonce/authentication, Firebase session exchange, refresh and one-time handoff exchange at the Cloudflare edge. OTP request/verification routes are retired by ADR-010 and must not be restored. **Blocked:** Cloudflare documentation confirms the binding exists and is approximate per location, but the official pricing information surfaced usage-based Rate Limiting charges without confirming whether Worker binding calls are included in the current account plan. No binding/config was retained or deployed pending explicit cost confirmation. | Unverified pricing and entitlement; no configuration is enabled. The binding would be approximate per Cloudflare location, and IP-based counters can affect users behind shared mobile carrier NAT. | No edge limiter test can pass until the existing account plan and any rate-limit rule-request charges are confirmed. Do not deploy or add paid billing without owner approval. |
| 2. Error contract | `apps/backend/src/http.ts`, `shared/errors/src/index.ts`, relevant HTTP tests | Add stable request ID and error code to existing problem+json without leaking internal details | Breaking response shape, leaking exception details | Unit/integration tests for requestId on success/error, stable code, redaction |
| 3. Request IDs and logging | `apps/backend/src/http.ts`, `shared/logging/src/index.ts`, `apps/community-backend/src/index.ts`, `shared/ui/src/index.ts` | Generate/validate x-request-id, echo it, propagate in client requests, retain separate Community backend | Trusting untrusted IDs, sensitive log fields, Community boundary drift | Tests for generated/accepted IDs, response header, propagation, and redaction of tokens/passwords/phone/email |
| 4. Idempotency | `apps/backend/src/idempotency.ts`, quote/service/messaging route files and their existing tests | Extend existing helper only where absent on quote decisions, service status transitions, and message creation | Transaction races, replay across users/routes, payload mismatch | Duplicate same key returns first result; changed payload conflicts; exactly one persisted record |
| 5. D1 authorization | Existing `accounts`, `quotes`, `services`, `artisans`, `reels` route/service files and tests | Verify ownership/roles from D1 for sensitive operations, without weakening guards | Role/ownership regressions, added queries | Negative tests for another valid user for each touched sensitive operation |
| 6. Module boundaries | `scripts/eslint-rules/`, `scripts/validate-architecture.ts`, rule tests | Reject cross-module imports of private implementation files | False positives for public index imports or shared packages | Positive/negative fixture tests and CI architecture check |
| 7. Large UI files | `apps/customer/src/App.tsx`, `apps/artisan/src/App.tsx`, `apps/admin/src/App.tsx` plus narrowly scoped `views/` files only where necessary | Incremental extraction by screen, preserving behavior and current SPA contracts | UI regressions, bundle growth, navigation/session changes | Existing tests plus per-step typecheck/build; compare bundle artifacts |
| 8. Shared network client | `shared/ui/src/index.ts`, `apps/community/src/App.tsx` and tests | Ensure all apps use shared api; centralize one refresh attempt and logout on refresh failure | Refresh loops, duplicate requests, silent Community 401 | Mocked 401/refresh/retry tests; Community explicit failure-state test |
| 9. Append-only audit | New additive migration under `apps/backend/migrations/`, existing sensitive route/service files, audit tests | Record actor/action/target/time/requestId for sensitive actions; no hash chain in this phase | Missing event coverage, migration rollback and table ownership | Append-only trigger tests, actor/target/requestId assertions, migration up/down rehearsal only against isolated test DB |
| 10. CI and budgets | Existing `.github/workflows/`, `package.json`, build scripts, size-budget script if absent | Enforce typecheck/lint/architecture/unit/integration/E2E and bundle-size ceiling; use one release workflow | Slow/flaky CI, arbitrary budgets | Full CI green; measured baseline before setting thresholds; Playwright smoke only if stable fixtures support the journey |
| 11. Migration discipline | New migration(s), `docs/migrations/` or migration-local README, CI validation | Additive expand-first changes and rollback instructions | D1 SQLite rollback limitations, accidental destructive migration | Static migration policy check and test DB forward/rollback rehearsal |

## Execution rules

1. Re-inspect every target file on this branch before editing; this plan is not proof that an item exists.
2. No production deploy, Cloudflare production rule mutation, secrets change, or production D1 migration.
3. No paid plan, paid product, new vendor, Durable Object, Logpush, SMS or media provider.
4. Do not enable a Cloudflare rate-limit binding or WAF rule until official account-specific pricing/entitlement is confirmed. Existing application-level login attempt controls remain; they are not equivalent to edge protection.
5. Keep Community Worker/D1 independent; only share contracts and client behavior.
6. Do not implement enterprise multi-tenancy, OIDC, SAML, SCIM, invoice/work-order APIs, escrow, online payments or Jobs & Recruitment.
7. Record bundle, cold-start and p95 measurements only when reproducible measurements exist; otherwise explicitly write **not measured**. Do not invent baselines.
8. No change is complete until its associated test and CI run pass.

## Execution status on this branch

| Package | Status | Evidence / limitation |
|---|---|---|
| 1. Edge abuse controls | **BLOCKED — not enabled** | Current code has no public OTP routes (ADR-010 retires them). Social/Firebase/login application counters exist. Cloudflare Worker Rate Limiting is documented as approximate per location; official account-specific pricing/entitlement is not confirmed, so no binding/WAF rule was configured. |
| 2. Error contract | Implemented in source | Existing problem response extended with stable code and requestId; unknown exceptions return generic detail; HTTP error logs carry requestId only. Unit tests added. |
| 3. Request IDs/logging | Implemented in source | Main and Community Workers accept safe IDs or generate one, return X-Request-Id, and CORS exposes it. Shared API client sends it on API/session/logout requests. No token, password, or phone is added to logs. |
| 4. Idempotency | Implemented for message send | Message creation now uses the existing idempotency helper; replay, one-row persistence and changed-payload conflict tests added. Quote and service paths already used the helper and remain covered by existing tests. |
| 5. D1 authorization | Existing controls retained; negative coverage extended | Auth guard reads account roles from D1; quote decision and service mutation validate ownership from D1. Cross-user negative tests added. |
| 6. Module boundaries | Implemented in CI source | Architecture validation resolves relative imports and rejects private cross-module paths; unit tests cover allowed public index and rejected internal imports. |
| 7. Large UI files | First extraction step only | Customer, Artisan and Admin type declarations moved to local types.ts files. Screen/view extraction is intentionally deferred to later small PRs to avoid a broad UI rewrite. |
| 8. Shared network client | Implemented in source | Community now uses the shared API client for absolute Community Worker URLs, bounded single refresh and explicit failure; tests cover retry once and refresh failure. Community Worker/D1 remain independent. |
| 9. Append-only audit | Implemented in source; migration not applied | Additive audit_events migration with update/delete guards; quote, service and admin/moderation actions recorded with actor/target/time/requestId; metadata redacted; admin-only read endpoint and tests added. No hash-chain or tamper-proof claim. |
| 10. CI/budgets | CI green; bundle measurements recorded | CI checks typecheck, lint, architecture, migration policy, unit/integration tests, Playwright E2E, all workspace builds, seven PWA manifests and gzip budgets. Measured frontend/Worker gzip sizes are recorded in docs/performance/bundle-budget.md. Cold-start, pre-change bundle baseline, real-device performance and API p95 are **not measured**. Existing deployment workflows were not consolidated because that could change release behavior; no release workflow was executed. |
| 11. Migration discipline | Implemented for new migration | Migration 0041 is additive and has a rollback note; CI checks new migrations for destructive operations and required rollback documentation. |

### Release safety

This branch has not been deployed. Migration 0041 has not been applied to staging or production D1. No production Worker, Pages project, secret, Cloudflare billing setting or production environment was changed. CI and CodeQL passed on 4aca243ebd59714b22f8ae62aa275c899ea9bd04 (AMAL CI run 52470627977; CodeQL checks successful). A documentation-only follow-up commit will rerun these checks.

