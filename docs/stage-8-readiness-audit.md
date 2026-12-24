# AMAL — Stage 8: GitHub and Cloudflare Settings Audit

**Date:** 2026-12-24  
**Repository:** `gmailkettaf-hue/Amel`  
**Git branch:** `main`  
**Scope:** account/repository settings and live Cloudflare resources. This stage is not an application-readiness review.

## GitHub — verified

- Repository visibility: **public**.
- Default branch: `main`.
- Current branch head at audit: `77eb00a22fc47e1b0285a52751b1da0446ccfe70`.
- Branch protection on `main`: **disabled**; required status checks enforcement is off.
- Repository rulesets: **none**.
- The repository's workflows are manually triggered (`workflow_dispatch`); no automatic push/PR validation workflow is currently present.
- Workflow source references these GitHub Actions settings:
  - Variables: `CLOUDFLARE_ACCOUNT_ID`.
  - Secrets: `CLOUDFLARE_API_TOKEN`, `AMAL_BACKUP_ENCRYPTION_KEY`, `AMAL_STAGING_JWT_SECRET`, `AMAL_PRODUCTION_JWT_SECRET`, `AMAL_LOADTEST_JWT_SECRET`.
  - GitHub Environment: `production` is referenced by production deployment/restore jobs.

## GitHub — not verifiable through the available connection

- Whether each referenced Actions secret and variable is actually configured.
- Whether the `production` Environment has required reviewers, branch restrictions, or environment-scoped secrets.
- Repository Actions default token permissions and other administrative settings.
- The connected GitHub interface in this session can read repository/branch/ruleset metadata but does not expose write operations for branch protection, rulesets, Environment reviewers, or Actions settings. No such settings were changed.

## Cloudflare — verified live inventory

Account has one accessible account. The active account's Workers subdomain is `wissal-algeria.workers.dev`.

### Workers

| Worker | workers.dev | Logpush | Usage model |
|---|---|---:|---|
| `amal-backend` | enabled | off | standard |
| `amal-backend-staging` | enabled | off | standard |
| `amal-backend-loadtest` | enabled | off | standard |
| `amel` (legacy/unrelated) | disabled | off | standard |

The legacy `amel` Worker is explicitly outside this stage's scope and was not modified.

### D1 databases

| Database | Environment |
|---|---|
| `amal-staging` | Staging |
| `amal-production` | Production |
| `amal-loadtest-2026` | Load test |

The three database UUIDs match the corresponding bindings in `apps/backend/wrangler.toml`. This inventory check did not read or write database rows and did not apply migrations.

### Pages projects

Six Pages projects exist: `amal-core`, `amal-customer`, `amal-artisan`, `amal-reels`, `amal-advertising`, and `amal-admin`.

- All six have production branch `main`.
- Each has its expected `*.pages.dev` domain.
- Each has a Staging alias `staging.amal-*.pages.dev`.
- The latest Staging preview deployment reported success for commit `c4a3fbe74b842d03ecafeceb4da8f4a21426c215`.
- Latest production deployments reported success, but they are older commits and do not represent the current `main` head.
- Some Pages projects show empty Preview environment variables in their saved project settings. The manual Pages deployment workflow supplies the relevant `VITE_*` values at build time, so this alone does not prove the deployed preview bundle is misconfigured.
- Core's saved Production Pages variables include app URLs but not every possible app URL. The manual deployment workflow also injects its own build-time values; inspect the actual workflow/build contract before changing project settings.

### Other services and account resources

- No KV namespaces were returned.
- No Queues were returned.
- No Zones/custom domains were returned for the account.
- R2 is not enabled; the API reports that R2 must be enabled through the Cloudflare Dashboard.
- No paid subscription or service was activated.

## Settings gaps and decisions

1. **GitHub branch protection:** `main` is unprotected and no rulesets exist. Any change must preserve the agreed direct-work-on-`main` workflow; a blanket PR-required rule would conflict with that workflow. No change was made because this session's GitHub connection lacks settings-write capability.
2. **GitHub production Environment:** reviewer requirements and environment restrictions remain unknown and need verification in GitHub Settings.
3. **GitHub Actions secrets/variables:** names are confirmed from workflow source; actual presence/validity cannot be confirmed without exposing or testing them. Never display secret values.
4. **Cloudflare observability:** Worker Logpush is off. Do not turn on Logpush or paid analytics without an explicit cost/privacy decision.
5. **R2/media storage:** R2 is not enabled. Do not enable a paid plan or provision storage without explicit cost approval and an accepted media architecture.
6. **Queues/KV:** none currently exist. Do not provision them unless an approved module/workflow requires them.
7. **Domains/DNS:** no Cloudflare Zone/custom domain is attached to this account; current Pages/Worker subdomains are in use. Do not register, transfer, or change DNS without an explicit domain decision.

## Actions taken

- Read the live Cloudflare account inventory, Worker settings/subdomain status, D1 inventory, and all six Pages project configurations.
- Read GitHub repository metadata, `main` branch protection status, rulesets, and workflow source references for Actions secrets/variables/environments.
- Corrected the Stage 8 roadmap scope to GitHub and Cloudflare settings.
- No Cloudflare settings were mutated. No GitHub administrative settings were mutated. No deployment, D1 migration, D1 write, paid activation, or secret rotation was performed.

## Completion status

**Audit: completed for the settings exposed by the connected APIs. Configuration: incomplete.**

Remaining work requires access to GitHub Settings to inspect/adjust repository rules and the `production` Environment, and an explicit decision for any Cloudflare observability, storage, queues, KV, or custom-domain provisioning. This report does not imply those settings are configured.
## Additional Worker settings verification — 2026-12-24

A second read-only inspection of the three active `amal-*` Workers' script settings confirmed:

| Worker | APP_ENV | Logpush | Observability setting | Usage model |
|---|---|---:|---|---|
| `amal-backend` | production | off | unset (`null`) | standard |
| `amal-backend-staging` | staging | off | unset (`null`) | standard |
| `amal-backend-loadtest` | test | off | unset (`null`) | standard |

- The configured D1 bindings still match the intended Production, Staging, and Load-test databases.
- Cloudflare returns secret-binding names for the Workers, but secret values are not readable and were not requested or exposed. This confirms bindings are attached, not that their values are valid.
- `observability` is not explicitly configured on any of the three Workers. No observability or Logpush setting was changed.
- The Worker settings API's usage-model endpoint returned HTTP 415 for this session; the usage model above is taken from the successful script-settings response, not from that failed endpoint.
- Compatibility date remains `2024-12-01` on all three active Workers. This was recorded, not changed; changing runtime compatibility can affect application behavior and requires a separate code/runtime review.

## Access boundary confirmed

The available GitHub connector exposes repository and ruleset reads but no administrative write operation for branch protection, rulesets, Actions settings, or Environment protection. It also does not expose the sensitive Actions secrets API. Therefore those GitHub settings cannot be completed through the currently connected GitHub interface. Cloudflare's API can mutate Worker settings, but observability/Logpush changes are intentionally left untouched until their data-retention, privacy, and potential cost implications are approved.
## GitHub Actions workflow configuration review — 2026-12-24

Read all 19 workflow files currently present under `.github/workflows/` on `main`:

- All 19 define explicit workflow-level `permissions`; 18 use `contents: read`, and `deploy-production.yml` uses `contents: read` plus `actions: read`. No workflow requests write-scoped `GITHUB_TOKEN` permissions.
- 18 workflows are manually dispatched with `workflow_dispatch`. `d1-backup.yml` additionally has a daily scheduled trigger (`25 3 * * *`).
- No workflow in the reviewed set declares `push` or `pull_request` triggers. Therefore there is no automatic push/PR validation pipeline in this set; this is distinct from the scheduled D1 backup.
- Production deployment jobs explicitly target the GitHub `production` Environment in the deployment workflows. The Environment's reviewer/branch restrictions and secret configuration remain unreadable through this connection.
- The authenticated GitHub identity has repository `admin` permission on `gmailkettaf-hue/Amel`. Despite that repository permission, the connected GitHub tool exposes no administrative write operation for branch protection, rulesets, repository Actions settings, or Environment protection. No GitHub setting was changed.
- Explicit workflow permissions are least-privilege at the workflow token level. The repository-wide Actions default token permission setting remains unverified.



## Cloudflare follow-up verification — 2026-12-24

A further read-only inspection was completed through the Cloudflare API. No settings or resources were changed.

### Worker wiring and runtime settings

- The three active Workers were inspected with Cloudflare's deployed-architecture view:
  - `amal-backend` binds `DB` to `amal-production`.
  - `amal-backend-staging` binds `DB` to `amal-staging`.
  - `amal-backend-loadtest` binds `DB` to `amal-loadtest-2026`.
- Production and Staging each expose cron triggers `*/5 * * * *` and `0 3 * * *`. Loadtest has no cron trigger in the deployed configuration.
- All three have workers.dev and version-preview URLs enabled. Cloudflare's deployed view reports Worker Logs and Traces disabled.
- Script settings confirm `usage_model=standard`, `compatibility_date=2024-12-01`, and no compatibility flags on all three. These values were recorded, not changed.
- Secret binding names were inspected without reading or displaying values:
  - Production: `AUTH_PEPPER`, `JWT_SECRET`, `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`, `OWNER_BOOTSTRAP_SECRET`.
  - Staging: `AUTH_PEPPER`, `JWT_SECRET`, `OWNER_BOOTSTRAP_SECRET`, `STAGING_OTP_BYPASS`.
  - Loadtest: `AUTH_PEPPER`, `JWT_SECRET`.
- The presence of a secret binding does not establish that its value is valid or safe. In particular, the value of `STAGING_OTP_BYPASS` was not read; its effective behavior remains unverified. Mux credentials remain present as bindings only and do not override the application's explicit provider opt-in gate.

### D1 configuration

- The three D1 databases are in separate Production, Staging, and Loadtest roles and match the corresponding deployed Worker bindings.
- Production and Staging report jurisdiction `eu`; Loadtest has no explicit jurisdiction set.
- Read replication is disabled for all three databases.
- Cloudflare returned a current Time Travel bookmark for each database. This proves a bookmark was available at inspection time; it is not proof of an independently retained, encrypted, off-account backup or a tested restore.
- No database rows were read or written, no export/import was started, and no restore or migration was attempted.

### Pages configuration and domains

- The custom-domain endpoint returned no custom domains for any of the six Pages projects; each currently relies on its `*.pages.dev` domain.
- All six project configurations report `fail_open=true` for deployment configuration application. This was recorded only; no change was made.
- Saved Production Pages variable names (values intentionally omitted):
  - `amal-core`: `VITE_ADMIN_APP_URL`, `VITE_ARTISAN_APP_URL`, `VITE_CUSTOMER_APP_URL`, `VITE_REELS_APP_URL`.
  - `amal-customer`, `amal-artisan`, `amal-advertising`: `VITE_API_BASE_URL`.
  - `amal-reels`, `amal-admin`: no saved Production environment variables returned.
- Saved Preview variables are empty for Core, Customer, Artisan, Reels, and Admin; Advertising has `VITE_API_BASE_URL`. This must be interpreted alongside the GitHub deployment workflows, which inject build-time values. It is not by itself proof of a broken deployed bundle.
- None of the six Pages project deployment configurations declares D1, KV, R2, Queue producer, or Worker service bindings.

### Account-level services and API limitation

- Fresh account inventory again returned zero KV namespaces, zero Queuing resources, and zero Zones.
- The R2 bucket-list API returned HTTP 403 / error 10042, explicitly stating that R2 must first be enabled through the Cloudflare Dashboard. R2 remains disabled; it was not activated.
- The Worker usage-model GET endpoint returned HTTP 415 / error 10001 because the connector request was rejected on Content-Type. The usage model is instead confirmed from the successful Worker script-settings response as `standard`. Feedback was submitted to Cloudflare: `de4187ff-f2d1-400a-af1a-5650af1b4e8b`.

### Interpretation and remaining decisions

- Do not infer that the two daily/5-minute cron schedules are backup jobs; their presence alone does not identify their handler semantics. The separately reviewed GitHub Actions backup workflow remains the explicit daily backup mechanism.
- Do not change Worker compatibility dates, observability, Logpush, cron schedules, Pages fail-open behavior, environment variables, secret bindings, or database replication without a code/runtime review and the required approval.
- No R2 activation, paid subscription, DNS/domain change, deployment, migration, database write, secret read, or restore was performed.


## Final read-only verification — 2026-12-24

The latest verified `main` HEAD before this documentation update was `d3e2a316d9ad99f80e28f9d67031c4edd7245b35`.

### Pages fail-open semantics and current configuration

- Re-read the full project configuration for all six Pages projects. Both Production and Preview configurations report `fail_open=true` on all six projects.
- Cloudflare documents that **Fail open** continues serving static assets when the Pages Functions daily free-tier allowance is exhausted, even when a Function would normally run first. **Fail closed** returns an error page instead. This matters for routes whose security or business logic depends on Functions; static fallback must not be mistaken for a successful authenticated/API response.
- No fail-open value was changed. The correct setting depends on which paths use Pages Functions and whether static fallback could expose an unintended unauthenticated experience. Review route behavior before changing it.
- The Pages project API returned `source=null` for all six projects in this read. This API result alone is not proof that GitHub source integration is absent; no conclusion is drawn from it.
- The saved Production compatibility dates differ across Pages projects: Core and Reels `2026-12-22`, Advertising `2026-12-23`, Customer, Artisan and Admin `2024-12-01`. Recorded only; no compatibility date was changed.

### Observability and Logpush — account-level live state

- Account Observability usage endpoint reports plan `free`, status `normal`, sample rate `1`, and a daily ingestion limit of `500,000,000 bytes (500 MB)`.
- Cloudflare Workers Logs documentation states a maximum retention of 7 days and a 500 MB/day account-wide free ingestion allowance. Logs and traces share account-level allowances; usage beyond included allowances can be billable on Paid plans under the pricing effective 2026-12-01. Sampling reduces ingestion volume.
- The account-level Logpush jobs endpoint returned an empty list. All three active Workers independently report `logpush=false`; their script settings do not contain an explicit `observability` configuration. No Logpush jobs or Workers Logs/Traces were enabled.
- Workers Trace Events Logpush is a Workers Paid-plan feature; it is not enabled or approved for Amel.

### Current stage boundary

- This pass was read-only except for this documentation update. No production setting, environment variable, secret, domain, DNS record, Worker, Pages deployment, D1 database, or paid subscription was changed.
- GitHub administrative settings, Actions secret/variable presence, and the `production` Environment protection remain outside the current connector's readable/writable capabilities. These are genuine access/approval blockers, not unfinished API calls that can safely be retried here.
- No user decision has been made to enable observability, Logpush, R2, custom domains, or to change fail-open behavior. These must remain unchanged until explicitly approved.
