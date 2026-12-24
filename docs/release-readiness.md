> **Current-state reconciliation — 2026-12-23, verified source baseline `450984b62537f3332bcd9ce22574936e0d4d7964`; documentation subsequently reconciled:** CI run [`51366890317`](https://github.com/gmailkettaf-hue/Amel/actions/runs/51366890317) passed typecheck, lint, architecture validation, unit/integration tests, Playwright E2E, all workspace builds and the six-app PWA build verifier. PWA manifests and safe versioned service workers are now implemented in all six apps; real-device update/rollback acceptance remains open. Production commercial release remains **BLOCKED** by OTP provider, Edge rate limits, Algerian privacy/e-commerce legal review, media-provider approval, alerting, frontend test parity and real-user acceptance. Do not treat older deployment notes below as current without re-verification.
>
> **Production safety incident:** the pre-existing Core Pages workflow ran automatically on push and successfully deployed Core at commit `b930876b6802025ed26872f4c2e58859fe51c786` (run `51366085560`) before its push trigger was disabled. This was not an intentional release approval. No Backend Worker deployment or production D1 write/migration was performed. The Core workflow now skips push-triggered runs, requires explicit manual dispatch approval, and all frontend/Backend production workflows enforce `scripts/check-commercial-release.mjs` before production actions.
>
> **Historical snapshots below:** retain their original dates and are not current evidence unless rechecked.
# AMAL release-readiness gate

This checklist distinguishes the deployed backend from full product readiness. The AMAL production Worker is deployed and its live `/health` check passed. Production D1 is bound to the Worker and was not restored or data-mutated during deployment. All six React/Vite frontends have Cloudflare Pages projects. On 23 Dec 2026, production deployments for Core, Advertising and Admin completed successfully and their workflow URL checks passed; Customer, Artisan and Reels also have production deployments. Core's latest build now embeds the Advertising destination. The earlier Pages permission failure is historical and is no longer blocking deployment. OTP delivery remains intentionally deferred by ADR-002, so public registration/verification is not production-ready.

## Staging status and remaining controls

- [x] Provision remote D1 databases for staging and production in the EU jurisdiction and configure their real UUIDs in the corresponding Wrangler environments. The local development placeholder remains intentionally isolated.
- [x] At initial provisioning, apply the then-current 13 migrations to the remote staging database, record them in `d1_migrations`, and verify the schema. The initial schema was also applied to production; the current migration ledger is reconciled in the live audit below.
- [x] Staging Worker deployed; health, API version and anonymous-access smoke checks passed in the staging deployment workflow.
- [x] Staging JWT secret installed in the Worker.
- [x] Exact `CORS_ALLOWED_ORIGINS` for the four Pages production origins (Customer, Artisan, Reels, Admin) are committed in the staging and production Wrangler environment configuration. The new Worker deployment must complete before the live CORS policy is considered active.
- [ ] **Deferred by product decision (21 Dec 2026):** select and integrate a real Algerian SMS/OTP provider in a later phase. The deterministic `000000` sender remains restricted to `dev` and `test`; registration and OTP requests must fail closed in staging until delivery is configured.
- [ ] Configure Cloudflare Edge rate-limit rules for OTP requests, OTP verification and login as specified in Constitution §5.3.
- [ ] Cloudflare Workers Logs and Traces are enabled and verified for staging and production; the 2026-12-24 provider audit reports both disabled and `logpush=false`. Query-string redaction, external logs/error sink and alert delivery remain unverified.
- [x] Encrypted staging and production backup/restore automation exists; isolated disposable-D1 restore drills passed. Continue retaining encrypted pre-deployment backup artifacts.
- [ ] Build each frontend with the staging API origin in `VITE_API_BASE_URL` when the API is cross-origin; otherwise route `/api/*` to the Worker on the same origin.
- [ ] Verify staging CSP and security headers against the real frontend and API origins.

## Production backend status

- [x] Production Worker `amal-backend` deployed; live `/health` returned `{"ok":true,"service":"amal-backend"}`.
- [x] Production D1 binding configured as `amal-production`; production data was not restored or mutated by the deployment.
- [x] Fresh encrypted pre-deployment production backup was created and uploaded by the deployment workflow.
- [x] The production backup restore drill passed against a disposable EU D1 database; the live production database was not used as the restore target.
- [x] Expanded production API smoke checks passed in the successful production restore/deploy workflow: health, API version and anonymous access denial (401).
- [x] Created Cloudflare Pages projects for all six frontends: `amal-core.pages.dev`, `amal-customer.pages.dev`, `amal-artisan.pages.dev`, `amal-reels.pages.dev`, `amal-advertising.pages.dev`, and `amal-admin.pages.dev`.
- [x] Production deployments are active for all six projects. On 23 Dec 2026, Advertising and Admin were deployed together by `.github/workflows/deploy-advertising-admin.yml`; Core was redeployed by `.github/workflows/deploy-frontends.yml` with `VITE_ADVERTISING_APP_URL` configured. Both workflows completed their live URL checks successfully. Customer, Artisan and Reels already had successful production deployments.
- [x] Added exact Pages production origins to the staging and production Worker CORS allowlists. Custom domains remain unconfigured because the connected Cloudflare account has no zones.
- [ ] Configure and verify Edge rate limits, external log export and alert delivery. Cloudflare Workers Logs and Traces are currently reported disabled; query-string redaction is not verified.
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
- Historical initial provisioning applied the first 13 migrations. The 2026-12-24 live ledger now shows 21 applied in production, 25 in staging and 24 in loadtest; see the live audit at the top of this file.
- `apps/backend/wrangler.toml` now has separate `staging` and `production` environments with isolated `DB` bindings, `APP_ENV` values and the configured five-minute Outbox Cron plus daily maintenance Cron.
- The existing Cloudflare Worker named `amel` was inspected and deliberately left untouched: it is not the repository's configured `amal-backend` Worker and has no D1 binding.
- The staging Worker `amal-backend-staging` and production Worker `amal-backend` have since been deployed and health-checked. The unrelated Worker `amel` remains untouched.
- Six Pages projects are configured. Their latest production deployments are active; the Advertising/Admin and Core workflows completed successful build, deploy and live URL verification on 23 Dec 2026.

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

A successful CI run validates repository code; it does not provision Cloudflare resources or prove a remote release. The staging Worker was successfully deployed and smoke-tested in run `50943493526` on commit `2a8078b3ea210a326a21b519bb3114a02d1b84fb`. Subsequent CORS configuration changes are committed but await the latest successful CI → staging restore → staging deploy → production restore/deploy chain. The most recent CI run on commit `c6297dad4327676a881cd8b3f111819aa4388092` was still in progress at the last check.

> **Live provider/database audit — 2026-12-24 (supersedes conflicting status claims below):** Cloudflare reports production Worker version 12 (created 09:28 UTC) and staging Worker version 72 (created 15:06 UTC). Production D1 has 21 migration records, staging 25, and loadtest 24; the repository contains 25 migration files. Production is missing `0022_advertising_event_integrity.sql`, `0021_outbox_dlq_replay.sql` and `0023_reel_publication_audit.sql` schema, while current main source references the affected objects. Staging has the required schema; loadtest lacks the Reel audit migration. **Production deployment and migration are blocked until an explicitly approved, coordinated sequence is defined.** Cloudflare reports Workers Logs and Traces disabled on both production and staging (`logpush=false`); earlier checked boxes claiming enabled native invocation logs are not current. Staging has a `STAGING_OTP_BYPASS` secret binding whose value is not visible through metadata and must be verified fail-closed. No live data was written and no migrations/configuration/deployments were changed in this audit.


## Source-to-schema compatibility gate — 2026-12-24

The live production D1 audit is now mapped to exact current-main call sites. Do not deploy the current backend source against the 21-record production schema:

- `0021_outbox_dlq_replay.sql` is required by the five-minute `runMaintenance()` cron path and the Admin dead-letter list/replay endpoints.
- `0022_advertising_event_integrity.sql` is required by `POST /api/v1/advertising/events`.
- `0023_reel_publication_audit.sql` is required by Admin Reel publication transitions and `GET /api/v1/admin/reels/publication-audit`.

These are source-level deployment hazards; production Worker version 12 predates the relevant main commits, so this audit does not assert that the older deployed version is already failing. Before any authorized rollout, verify backup/restore readiness, apply and verify the missing schema changes first, then deploy the matching Worker and smoke-test each affected path. Preserve the already-applied `0021_mux_media_assets.sql` migration name and do not rename/renumber migration files. This section grants no deployment or migration approval.
