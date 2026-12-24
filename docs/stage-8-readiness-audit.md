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

