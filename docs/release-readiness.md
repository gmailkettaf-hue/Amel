# AMAL release-readiness gate

This checklist is an execution gate, not a declaration that deployment has happened. The repository currently contains a local D1 placeholder in `apps/backend/wrangler.toml`; remote deployment must remain blocked until the following items are provisioned and verified.

## Required before staging

- [ ] Provision the remote D1 database and replace the local placeholder `database_id` with its real UUID in the environment-specific deployment configuration.
- [ ] Apply every migration to the remote staging database and verify the resulting schema.
- [ ] Configure `JWT_SECRET` as a Worker secret (at least 32 characters); never commit it or expose it through a `VITE_*` variable.
- [ ] Set `APP_ENV=staging` and set `CORS_ALLOWED_ORIGINS` to the exact HTTPS origins of the three staging applications.
- [ ] Provision a real Algerian SMS/OTP provider and its credentials. The deterministic `000000` sender is intentionally restricted to `dev` and `test`; registration and OTP requests must fail closed in staging until delivery is configured.
- [ ] Configure Cloudflare Edge rate-limit rules for OTP requests, OTP verification and login as specified in Constitution §5.3.
- [ ] Configure the approved external Worker logs/error sink and verify that authorization headers, tokens, passwords and sensitive personal data are redacted.
- [ ] Implement and rehearse the accepted D1 backup procedure from ADR-006. Confirm restore steps and retention against the actual Cloudflare account and plan.
- [ ] Build each frontend with the staging API origin in `VITE_API_BASE_URL` when the API is cross-origin; otherwise route `/api/*` to the Worker on the same origin.
- [ ] Verify staging CSP and security headers against the real frontend and API origins.

## Required before production

- [ ] Complete staging smoke and workflow acceptance tests using real OTP delivery and non-production accounts.
- [ ] Confirm D1 backup and restore rehearsal, access ownership and incident contacts.
- [ ] Confirm production domains, CORS allowlist, CSP, HSTS and Edge rate limits.
- [ ] Confirm monitoring and alert delivery.
- [ ] Obtain the explicit production release approval required by Constitution §2 and §10, then deploy through the protected GitHub Environment.

## Implemented repository checks

The CI workflow runs dependency installation, TypeScript project typechecking, ESLint, architecture validation, unit/integration coverage, Playwright browser installation, E2E tests and workspace builds.

### Coverage exception — frontend release gate remains open

The latest verified CI run (commit `c952b5fdfd139aaee877d13595ad08c2224c59e2`, run `50796141030`) completed successfully, but its Istanbul reports show that the three frontend applications do **not** meet the Constitution's 60% frontend coverage target:

| Application | Line coverage | Target |
|---|---:|---:|
| Customer | 23.07% | 60% |
| Artisan | 20.00% | 60% |
| Admin | 44.44% | 60% |

Each frontend currently has only one shallow server-rendered markup test. These tests do not exercise authenticated states, interactive forms, API success/error paths or user workflows. The current per-file threshold entries in the three Vitest configs are not enforcing the intended 60% gate: CI passed despite the measured line coverage being below target. Treat the green CI result as build/test success only, not as evidence that frontend coverage compliance has been achieved.

Before closing this gate, replace the shallow tests with behavior-level component tests (including authenticated and unauthenticated states, form validation/submission, API failures and core workflows), configure Vitest's supported numeric coverage thresholds, and require all three applications to meet at least 60% line coverage. Do not lower the constitutional target or describe this gate as passed.

Playwright E2E coverage is split across the customer, artisan and admin applications, including customer artisan search and artisan phone-verification registration. These E2E tests validate browser workflows but do not increase Vitest/Istanbul unit-test coverage.

The backend workflow integration test covers the request → quote → service → review lifecycle, participant-only messaging, notification read operations, and moderation authorization. It also verifies notification recipients for quote submission, quote decisions, service creation and service status changes, rejects a second quote from the same artisan for the same request, and checks that an unrelated account cannot read a conversation or mark another participant's notification as read. Messaging is checked from both customer and artisan sides. Accounts route tests cover refresh-token rotation, rejection of reused tokens, and concurrent refresh attempts where only one rotation may succeed.

A successful CI run validates repository code; it does not provision Cloudflare resources or prove a remote release. Do not run `deploy:staging` or `deploy:prod` until the corresponding remote D1 configuration, Worker secrets, OTP provider and operational controls above are actually provisioned.
