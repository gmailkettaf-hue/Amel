# AMAL release-readiness gate

This checklist distinguishes the deployed backend from full product readiness. The AMAL production Worker is deployed and its live `/health` check passed. Production D1 is bound to the Worker and was not restored or data-mutated during deployment. The three React/Vite frontends are present in the repository and pass CI builds/tests, but no Cloudflare Pages projects currently exist in the connected account; public frontend hosting and custom-domain routing are therefore not complete. OTP delivery is intentionally deferred by ADR-002, so public registration/verification is not production-ready.

## Staging status and remaining controls

- [x] Provision remote D1 databases for staging and production in the EU jurisdiction and configure their real UUIDs in the corresponding Wrangler environments. The local development placeholder remains intentionally isolated.
- [x] Apply all 13 repository migrations to the remote staging database, record them in `d1_migrations`, and verify the schema. The same initial schema and migration history were also applied to the new production database.
- [x] Staging Worker deployed; health, API version and anonymous-access smoke checks passed in the staging deployment workflow.
- [x] Staging JWT secret installed in the Worker.
- [ ] Set `CORS_ALLOWED_ORIGINS` to exact HTTPS frontend origins after frontend hosting/origins are provisioned.
- [ ] **Deferred by product decision (21 Dec 2026):** select and integrate a real Algerian SMS/OTP provider in a later phase. The deterministic `000000` sender remains restricted to `dev` and `test`; registration and OTP requests must fail closed in staging until delivery is configured.
- [ ] Configure Cloudflare Edge rate-limit rules for OTP requests, OTP verification and login as specified in Constitution §5.3.
- [ ] Configure the approved external Worker logs/error sink and verify that authorization headers, tokens, passwords and sensitive personal data are redacted.
- [x] Encrypted staging and production backup/restore automation exists; isolated disposable-D1 restore drills passed. Continue retaining encrypted pre-deployment backup artifacts.
- [ ] Build each frontend with the staging API origin in `VITE_API_BASE_URL` when the API is cross-origin; otherwise route `/api/*` to the Worker on the same origin.
- [ ] Verify staging CSP and security headers against the real frontend and API origins.

## Production backend status

- [x] Production Worker `amal-backend` deployed; live `/health` returned `{"ok":true,"service":"amal-backend"}`.
- [x] Production D1 binding configured as `amal-production`; production data was not restored or mutated by the deployment.
- [x] Fresh encrypted pre-deployment production backup was created and uploaded by the deployment workflow.
- [x] The production backup restore drill passed against a disposable EU D1 database; the live production database was not used as the restore target.
- [ ] Run the expanded production API smoke checks (API version and anonymous access denial) on the next approved deployment; the original launch run verified `/health` only.
- [x] Created Cloudflare Pages projects for customer, artisan and admin: `amal-customer.pages.dev`, `amal-artisan.pages.dev`, and `amal-admin.pages.dev`. Deployment is automated by `.github/workflows/deploy-frontends.yml`; verify its first run before treating public frontend release as complete.
- [x] Added exact Pages production origins to the staging and production Worker CORS allowlists; custom domains remain unconfigured because the connected Cloudflare account has no zones.
- [ ] Configure and verify Edge rate limits and an approved external logs/error sink with redaction.
- [ ] Select and implement an Algeria-capable SMS/OTP provider under a superseding ADR-002. Registration/OTP must remain unavailable outside dev/test until then.
- [ ] Complete real-user end-to-end acceptance, alert delivery and incident ownership before describing AMAL as a fully launched marketplace.

The backend Worker launch is complete; full marketplace/product launch is not yet established.

## Deployment automation

- `.github/workflows/deploy-staging.yml` listens for a successful `AMAL CI` run on `main`, checks out the exact verified commit, installs the frozen lockfile, and deploys the `staging` Wrangler environment. It then installs the staging `JWT_SECRET` as a Worker secret.
- Staging requires GitHub Actions secret `CLOUDFLARE_API_TOKEN`, repository variable `CLOUDFLARE_ACCOUNT_ID`, secret `AMAL_STAGING_JWT_SECRET`, and repository variable `AMAL_STAGING_BACKUP_VERIFIED=true` after ADR-006's independent encrypted export and restore rehearsal. If any is missing, deployment is explicitly skipped with a warning; CI success alone does not claim a deployment.
- Production deployment was executed by the `deploy-production` job gated behind a successful `restore-drill` job in `.github/workflows/production-restore-drill.yml`, targeting the GitHub `production` Environment. The separate `.github/workflows/deploy-production.yml` remains manual-only and must not be mistaken for the workflow that performed the launch.
- Configure at least one required reviewer and prevent self-review in GitHub Settings → Environments → production before using the production workflow. The repository connection available here cannot configure GitHub Environment protection or write GitHub Actions secrets.
- The backend build now performs Wrangler dry-run packaging for the base, staging, and production configurations, so environment-specific config errors are caught by CI.
- SMS/OTP integration is explicitly deferred by product decision (21 Dec 2026). OTP remains intentionally unavailable outside `dev/test`. Staging and production user registration/OTP flows cannot be released until ADR-002 selects and implements a real Algerian SMS provider. No provider or credentials were invented.

## Cloudflare provisioning completed

- Staging database: `amal-staging` (EU jurisdiction).
- Production database: `amal-production` (EU jurisdiction).
- Both databases contain the 13 migrations currently in `apps/backend/migrations/`; `d1_migrations` records all 13 filenames.
- `apps/backend/wrangler.toml` now has separate `staging` and `production` environments with isolated `DB` bindings, `APP_ENV` values and the configured five-minute Outbox Cron plus daily maintenance Cron.
- The existing Cloudflare Worker named `amel` was inspected and deliberately left untouched: it is not the repository's configured `amal-backend` Worker and has no D1 binding.
- The staging Worker `amal-backend-staging` and production Worker `amal-backend` have since been deployed and health-checked. The unrelated Worker `amel` remains untouched.
- The connected Cloudflare account currently reports zero Pages projects. Frontend hosting is not configured.

## Initial D1 backup snapshot

- Cloudflare Time Travel bookmarks were successfully retrieved for both remote databases.
- The live-row inventory was checked in both environments: 13 migration records, 12 service categories and 24 service items; all other application tables and the FTS5 virtual table contained zero rows.
- An environment-specific logical SQL data export was generated for each database and encrypted with AES-256-GCM. The encrypted archive and decryption helper were delivered separately; keep the encryption key stored separately from the archive.
- The D1 export API's standard import-compatible format rejects the FTS5 virtual table, so the delivered logical export relies on replaying migrations `0001`–`0013` from the recorded source commit before importing the data rows.
- The automated staging and production restore drills now restore encrypted backups into disposable D1 databases, verify integrity/foreign keys/schema and rebuild FTS5. They do not mutate the live databases. The workflows do not by themselves constitute a second-person sign-off for the original manually delivered archive.

## Implemented repository checks

The CI workflow runs dependency installation, TypeScript project typechecking, ESLint, architecture validation, unit/integration coverage, Playwright browser installation, E2E tests and workspace builds.

### Frontend coverage gate — passed

The final verified CI run on `main` (commit `c208e907ef196740fd83f8b308ddd895f40951c8`, run `50864349255`) completed successfully. Istanbul reports show all three frontends meet the Constitution's 100% thresholds for statements, branches, functions and lines, including their application entrypoints:

| Application | Statements | Branches | Functions | Lines |
|---|---:|---:|---:|---:|
| Customer | 100% | 100% | 100% | 100% |
| Artisan | 100% | 100% | 100% | 100% |
| Admin | 100% | 100% | 100% | 100% |

Coverage includes all TypeScript and TSX source under each frontend `src` directory; test files are excluded. DOM behavior tests and entrypoint bootstrap tests run under Vitest/jsdom. The 100% gate is enforced by numeric Vitest/Istanbul thresholds and passed in the final main-branch CI run.

The CI run validates repository code. It does not provision Cloudflare resources or prove a remote release.

Playwright E2E coverage is split across the customer, artisan and admin applications, including customer artisan search and artisan phone-verification registration. These E2E tests validate browser workflows but do not increase Vitest/Istanbul unit-test coverage.

The backend workflow integration test covers the request → quote → service → review lifecycle, participant-only messaging, notification read operations, and moderation authorization. It also verifies notification recipients for quote submission, quote decisions, service creation and service status changes, rejects a second quote from the same artisan for the same request, and checks that an unrelated account cannot read a conversation or mark another participant's notification as read. Messaging is checked from both customer and artisan sides. Accounts route tests cover refresh-token rotation, rejection of reused tokens, and concurrent refresh attempts where only one rotation may succeed.

A successful CI run validates repository code; it does not provision Cloudflare resources or prove a remote release. The latest staging workflow run completed without deploying: its logs showed the Cloudflare API token and staging backup-verification flag were empty. A green workflow result in this case means the guarded deployment step skipped, not that a Worker was deployed. Do not run `deploy:staging` or `deploy:prod` until the corresponding remote D1 configuration, Worker secrets, OTP provider and operational controls above are actually provisioned.
