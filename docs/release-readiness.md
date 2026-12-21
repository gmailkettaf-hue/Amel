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

The CI workflow runs dependency installation, TypeScript project typechecking, ESLint, architecture validation, unit/integration coverage, Playwright browser installation, E2E tests and workspace builds. Playwright coverage is split across the customer, artisan and admin applications, including customer artisan search and artisan phone-verification registration.

The backend workflow integration test covers the request → quote → service → review lifecycle, participant-only messaging, notification read operations, and moderation authorization. It also verifies notification recipients for quote submission, quote decisions, service creation and service status changes, rejects a second quote from the same artisan for the same request, and checks that an unrelated account cannot read a conversation or mark another participant's notification as read. Messaging is checked from both customer and artisan sides. Accounts route tests cover refresh-token rotation, rejection of reused tokens, and concurrent refresh attempts where only one rotation may succeed.

A successful CI run validates repository code; it does not provision Cloudflare resources or prove a remote release. Do not run `deploy:staging` or `deploy:prod` until the corresponding remote D1 configuration, Worker secrets, OTP provider and operational controls above are actually provisioned.
