# AMAL release-readiness gate

This checklist is an execution gate, not a declaration that deployment has happened. The repository keeps a local-only D1 placeholder for development. Separate remote staging and production D1 databases have now been provisioned in the connected Cloudflare account, and the environment-specific Wrangler bindings are committed. Deployment remains gated on secrets, OTP delivery, operational controls and verification.

## Required before staging

- [x] Provision remote D1 databases for staging and production in the EU jurisdiction and configure their real UUIDs in the corresponding Wrangler environments. The local development placeholder remains intentionally isolated.
- [x] Apply all 13 repository migrations to the remote staging database, record them in `d1_migrations`, and verify the schema. The same initial schema and migration history were also applied to the new production database.
- [ ] Configure `JWT_SECRET` as a Worker secret (at least 32 characters); never commit it or expose it through a `VITE_*` variable.
- [ ] Set `APP_ENV=staging` and set `CORS_ALLOWED_ORIGINS` to the exact HTTPS origins of the three staging applications.
- [ ] **Deferred by product decision (21 Dec 2026):** select and integrate a real Algerian SMS/OTP provider in a later phase. The deterministic `000000` sender remains restricted to `dev` and `test`; registration and OTP requests must fail closed in staging until delivery is configured.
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

## Deployment automation

- `.github/workflows/deploy-staging.yml` listens for a successful `AMAL CI` run on `main`, checks out the exact verified commit, installs the frozen lockfile, and deploys the `staging` Wrangler environment. It then installs the staging `JWT_SECRET` as a Worker secret.
- Staging requires GitHub Actions secret `CLOUDFLARE_API_TOKEN`, repository variable `CLOUDFLARE_ACCOUNT_ID`, secret `AMAL_STAGING_JWT_SECRET`, and repository variable `AMAL_STAGING_BACKUP_VERIFIED=true` after ADR-006's independent encrypted export and restore rehearsal. If any is missing, deployment is explicitly skipped with a warning; CI success alone does not claim a deployment.
- `.github/workflows/deploy-production.yml` is manual-only (`workflow_dispatch`) and targets the GitHub `production` Environment. It requires `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `AMAL_PRODUCTION_JWT_SECRET`, and `AMAL_PRODUCTION_BACKUP_VERIFIED=true` after the production backup/restore checks.
- Configure at least one required reviewer and prevent self-review in GitHub Settings → Environments → production before using the production workflow. The repository connection available here cannot configure GitHub Environment protection or write GitHub Actions secrets.
- The backend build now performs Wrangler dry-run packaging for the base, staging, and production configurations, so environment-specific config errors are caught by CI.
- SMS/OTP integration is explicitly deferred by product decision (21 Dec 2026). OTP remains intentionally unavailable outside `dev/test`. Staging and production user registration/OTP flows cannot be released until ADR-002 selects and implements a real Algerian SMS provider. No provider or credentials were invented.

## Cloudflare provisioning completed

- Staging database: `amal-staging` (EU jurisdiction).
- Production database: `amal-production` (EU jurisdiction).
- Both databases contain the 13 migrations currently in `apps/backend/migrations/`; `d1_migrations` records all 13 filenames.
- `apps/backend/wrangler.toml` now has separate `staging` and `production` environments with isolated `DB` bindings, `APP_ENV` values and the configured five-minute Outbox Cron plus daily maintenance Cron.
- The existing Cloudflare Worker named `amel` was inspected and deliberately left untouched: it is not the repository's configured `amal-backend` Worker and has no D1 binding.
- No Worker was deployed as part of provisioning. The staging and production Worker deployments remain gated on secrets and release configuration.

## Initial D1 backup snapshot

- Cloudflare Time Travel bookmarks were successfully retrieved for both remote databases.
- The live-row inventory was checked in both environments: 13 migration records, 12 service categories and 24 service items; all other application tables and the FTS5 virtual table contained zero rows.
- An environment-specific logical SQL data export was generated for each database and encrypted with AES-256-GCM. The encrypted archive and decryption helper were delivered separately; keep the encryption key stored separately from the archive.
- The D1 export API's standard import-compatible format rejects the FTS5 virtual table, so the delivered logical export relies on replaying migrations `0001`–`0013` from the recorded source commit before importing the data rows.
- **Restore rehearsal remains open.** Do not set `AMAL_STAGING_BACKUP_VERIFIED` or `AMAL_PRODUCTION_BACKUP_VERIFIED` to `true` until a second person has verified the encrypted files, performed a restore into a separate empty D1 database, and checked the restored row counts and application behavior.

## Implemented repository checks

The CI workflow runs dependency installation, TypeScript project typechecking, ESLint, architecture validation, unit/integration coverage, Playwright browser installation, E2E tests and workspace builds.

### Coverage exception — frontend release gate remains open

The latest verified CI run (commit `aaa0eee824541e493968c578e30dba969997c2ad`, run `50810967351`) completed successfully, including typecheck, lint, architecture validation, unit/integration tests, Playwright E2E and all workspace builds. The Istanbul reports from that run confirm that the three frontend applications still do **not** meet the Constitution's 60% frontend line-coverage target:

| Application | Line coverage | Target |
|---|---:|---:|
| Customer | 23.07% | 60% |
| Artisan | 18.75% | 60% |
| Admin | 44.44% | 60% |

Each frontend currently has only one shallow server-rendered markup test. The latest Playwright suite exercises customer category/commune search, artisan availability and quote submission, and admin moderation search/decision workflows, but Playwright coverage does not increase Vitest/Istanbul frontend line coverage. The unit-test gap remains open: add behavior-level component tests for authenticated states, interactive forms, API success/error paths and core workflows. The current per-file threshold entries in the three Vitest configs are not enforcing the intended 60% gate: CI passed despite the measured line coverage being below target. Treat the green CI result as build/test success only, not as evidence that frontend coverage compliance has been achieved.

Before closing this gate, replace the shallow tests with behavior-level component tests (including authenticated and unauthenticated states, form validation/submission, API failures and core workflows), configure Vitest's supported numeric coverage thresholds, and require all three applications to meet at least 60% line coverage. Do not lower the constitutional target or describe this gate as passed.

Playwright E2E coverage is split across the customer, artisan and admin applications, including customer artisan search and artisan phone-verification registration. These E2E tests validate browser workflows but do not increase Vitest/Istanbul unit-test coverage.

The backend workflow integration test covers the request → quote → service → review lifecycle, participant-only messaging, notification read operations, and moderation authorization. It also verifies notification recipients for quote submission, quote decisions, service creation and service status changes, rejects a second quote from the same artisan for the same request, and checks that an unrelated account cannot read a conversation or mark another participant's notification as read. Messaging is checked from both customer and artisan sides. Accounts route tests cover refresh-token rotation, rejection of reused tokens, and concurrent refresh attempts where only one rotation may succeed.

A successful CI run validates repository code; it does not provision Cloudflare resources or prove a remote release. The staging workflow was verified to run after CI and to skip deployment because Cloudflare/GitHub secrets and the backup-verification flag are not configured. Do not run `deploy:staging` or `deploy:prod` until the corresponding remote D1 configuration, Worker secrets, OTP provider and operational controls above are actually provisioned.
