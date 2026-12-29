# AMAL deployment and recovery runbook

This runbook records operational controls remaining after the backend launch. The production Worker is live; this document does not declare the full marketplace/frontend launch complete.

## GitHub Actions configuration

In repository Settings → Secrets and variables → Actions:

### Repository secrets
- `CLOUDFLARE_API_TOKEN`: create a Cloudflare API token scoped to the AMAL account with the minimum Workers Scripts deployment and D1 read/write permissions required by Wrangler. Do not paste the token into issues, commits, chat, or workflow logs.
- `AMAL_STAGING_JWT_SECRET`: unique random secret, at least 32 characters.
- `AMAL_PRODUCTION_JWT_SECRET`: a different unique random secret, at least 32 characters.

### Repository variables
- `CLOUDFLARE_ACCOUNT_ID`: the account ID already recorded in the connected Cloudflare setup.
- `AMAL_STAGING_BACKUP_VERIFIED`: keep unset/false until the staging restore drill below passes.

### Production Environment
Under Settings → Environments → production:
- Add `AMAL_PRODUCTION_BACKUP_VERIFIED` as an environment variable only after the production restore drill passes.
- Add at least one required reviewer and enable prevention of self-review where available.
- Keep the production JWT secret scoped to the production Environment if the workflow is later adjusted to use environment secrets; currently the workflow reads the repository secret named above.

Never set either backup verification variable to true merely to bypass the gate.

## Staging backup restore drill (required before staging deploy)

1. Preserve the delivered encrypted archive and store its decryption key separately. Do not put the key in GitHub, the repository, or the archive itself.
2. Have a second person independently verify the archive SHA-256 against the recorded value and confirm they can access the separately stored key.
3. Create a disposable D1 database in the same jurisdiction; never use the live staging or production database as the restore target.
4. Decrypt only in a controlled local workspace and confirm the SQL files are readable. Keep plaintext exports out of GitHub and shared artifacts.
5. Replay migrations `0001`–`0013` from the exact source commit recorded with the backup, then import the logical data export into the disposable database. The delivered export excludes the FTS5 virtual table because Cloudflare's native export path rejected that virtual table; recreate it through the migrations.
6. Verify SQLite integrity, migration records, category/service counts, foreign-key consistency and representative application queries.
7. Record the restore target, source commit, archive hash, reviewer, date, observed counts and any deviations in an access-controlled operations record.
8. Only after the second person signs off may the staging backup verification variable be set to `true`. Repeat the process independently for production before setting the production variable.

## Staging deployment acceptance

After the repository secret/variables and restore gate are ready:
1. Merge a CI-verified change to `main`; the staging workflow starts automatically after successful AMAL CI.
2. Confirm the deploy step actually runs (not a warning/skip).
3. Confirm the workflow's post-deployment HTTP health check passes at `https://amal-backend-staging.wissal-algeria.workers.dev/health`.
4. Verify D1 binding points to `amal-staging`, expected APP_ENV is `staging`, and scheduled triggers are present.
5. Run API integration/smoke checks with non-production data. Registration/OTP remains blocked until ADR-002's Algerian SMS provider is implemented; the deterministic development OTP must not be enabled in staging.

## Production backend already deployed

The production Worker `amal-backend` is deployed at `https://amal-backend.wissal-algeria.workers.dev`. The deployment workflow created a fresh encrypted pre-deployment backup, deployed the Worker, installed the production JWT secret and passed the live `/health` check. The production D1 database was not restored or data-mutated by that launch. The independent Worker `amel` was not modified.

The production restore workflow is the workflow that performed the deployment: its `deploy-production` job depends on a successful disposable-D1 `restore-drill` and uses the GitHub `production` Environment. The separate `deploy-production.yml` workflow is manual-only and is not the historical launch record.

## Remaining before full marketplace launch

- The three frontend builds passed, but deployment was blocked because the GitHub Actions Cloudflare API token lacks Pages deployment permission (Cloudflare API error 10000). Add `Cloudflare Pages: Edit` to the token stored as `CLOUDFLARE_API_TOKEN` in GitHub Actions, preserving Workers Scripts and D1 permissions, then rerun `.github/workflows/deploy-frontends.yml`.
- Custom domains are not configured because this Cloudflare account currently has no zones. Exact Pages origins are committed in the Worker CORS allowlist and will become active after the pending Worker deployment; do not use wildcard origins.
- Verify production CSP and HSTS against the actual hosted frontend/API topology.
- Configure Cloudflare Edge rate-limit rules and approved alert delivery. Free-plan Workers Logs, Traces and Issues are enabled only on Staging and loadtest at 5% sampling with query-string redaction; Production logging/tracing remains disabled. External log export is not configured.
- Select and implement an Algeria-capable SMS/OTP provider through a superseding ADR-002. Do not enable the development OTP in staging or production.
- Run production API smoke checks for API version and anonymous denial, then authenticated workflow acceptance using safe test accounts.
- Verify alerts, incident ownership and recovery contacts.

Never use the unrelated Worker `amel` as the AMAL production service.


## Live deployment parity update — 2026-12-24

- Production Worker version 12 (09:28 UTC) predates the current main-branch Advertising event integrity, Outbox DLQ replay and Reel publication audit changes. Staging Worker version 72 (15:06 UTC) is newer, but no exact Git SHA attestation was available.
- Production D1 has 21 migration records and is missing schema introduced by `0022_advertising_event_integrity.sql`, `0021_outbox_dlq_replay.sql` and `0023_reel_publication_audit.sql`. Staging has all corresponding objects (25 migration records); loadtest has 24 and lacks the Reel audit migration.
- Do not deploy current main to production or apply the missing migrations without explicit user authorization and a coordinated migration/deployment plan.
- Cloudflare currently reports Workers Logs and Traces disabled for staging and production, with `logpush=false`. Query-string redaction, external log export and alert delivery are not verified. Earlier instructions below that say native invocation logging is enabled are superseded.
- Staging has a `STAGING_OTP_BYPASS` secret binding; its value cannot be read from Worker metadata. Confirm it is not `true` except for a controlled test.


## Production schema compatibility hold — 2026-12-24

Current `main` must not be deployed to the live production D1 schema as it stands. The read-only audit found these exact source dependencies on migrations absent from production:

- `0021_outbox_dlq_replay.sql`: five-minute `runMaintenance()` scheduled path, Admin `GET /api/v1/admin/outbox/dead-letters`, and Admin `POST /api/v1/admin/outbox/dead-letters/:id/replay`.
- `0022_advertising_event_integrity.sql`: `POST /api/v1/advertising/events`.
- `0023_reel_publication_audit.sql`: Admin Reel publication transition audit writes and `GET /api/v1/admin/reels/publication-audit`.

This is a predicted compatibility failure if the current source is deployed before its schema, not evidence that production Worker version 12 (which predates these source commits) is currently failing.

For a separately authorized production change, use this order: verify the exact source SHA and live migration ledger; confirm a fresh recoverable backup; apply only the missing migrations without renaming existing migration files; verify the resulting schema objects and ledger; deploy the matching Worker; then smoke-test scheduled maintenance and each affected API using controlled test data. Stop on any ledger/schema mismatch. No migration or deployment is authorized by this runbook update.


## Free-tier Staging observability — 2026-12-29

- Cloudflare account plan was read as `free`, status `normal`, with a daily observability allowance of 500,000,000 bytes and seven-day retention. On Free, ingestion stops at the daily limit until the next UTC reset; overage ingestion is not billed. No plan upgrade or paid destination was enabled.
- `amal-backend-staging`, `amal-community-backend-staging` and the isolated `amal-backend-loadtest` have Workers observability enabled with 5% request/log/trace sampling, persisted logs and traces, real-time Issues enabled, query-string redaction enabled, and invocation logs disabled.
- Production Workers remain unchanged and observability remains disabled there.
- A sampled query for these three services over 2026-12-29 10:00–10:15 UTC returned no events. This is not proof of zero traffic or zero errors: at 5% sampling, no baseline was captured in that window.
- The Cloudflare issue `HttpServerError · HTTP 500` on `amal-backend-loadtest` has a first-observed timestamp of 2026-12-22 03:39:52 UTC and last-observed timestamp of 2026-12-22 03:43:31 UTC (20,775 grouped occurrences). Its occurrence endpoint currently returns no individual records. It is historical, not evidence of an active 2026-12-29 failure; leave it unresolved until a new sample or a verified reproduction clarifies its cause.
- The same observability settings are committed in `apps/backend/wrangler.toml` for Staging/loadtest and `apps/community-backend/wrangler.toml` for Community Staging, so later Staging deployments preserve them. Production configuration is intentionally not changed.
- Remaining: capture real staging traffic, establish p95/p99 and error-rate baselines, define SLOs, configure a cost-approved alert destination, and assign an on-call owner. Do not enable paid export destinations without approval.


## Restore-drill evidence — 2026-12-23

- Staging restore run [51447051974](https://github.com/gmailkettaf-hue/Amel/actions/runs/51447051974) completed successfully. It created a fresh encrypted backup, decrypted it, checked local SQLite integrity and foreign keys, restored into a disposable EU D1 database and verified the restore.
- Production restore run [51447324955](https://github.com/gmailkettaf-hue/Amel/actions/runs/51447324955) completed the same disposable-D1 restore process successfully. Its `deploy-production` job was explicitly skipped; this was not a Production deployment or migration.
- The Staging drill predates the current 0046 migration state. Repeat it against the latest Staging backup and source before declaring current Staging recovery verified. The Production drill is from 2026-12-23 and should be refreshed against a current production backup before the next Production release.
- Neither run proves a Worker rollback rehearsal. A separate rollback test is still required.

## Isolated transaction functional smoke — 2026-12-23

- Run [51446802923](https://github.com/gmailkettaf-hue/Amel/actions/runs/51446802923) passed with one virtual user and one iteration, completing a customer-to-artisan lifecycle with 19/19 checks.
- Summary recorded HTTP request p95 610 ms and full-flow duration 5.265 seconds. This is a single-iteration functional smoke, not a concurrency/load test, and must not be presented as a production latency SLO.
- The earlier run 51439330818 failed the previous 5-second transaction threshold at 7.459 seconds; the later passing run used a 10-second threshold. This demonstrates threshold adjustment, not a measured performance improvement.


## Staging failure notification

The `.github/workflows/staging-failure-alert.yml` workflow listens for failures from the Staging deploy, read-only catalog load test and disposable-D1 restore drill. It opens one deduplicated GitHub issue per failing workflow and appends subsequent failure run links as comments. This is a free repository-level notification path, not a substitute for an owned on-call rotation, delivery acknowledgement, paging, or measured SLOs. Keep the Production release gate closed on any Staging failure.
