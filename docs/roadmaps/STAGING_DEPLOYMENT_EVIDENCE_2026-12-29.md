# Amal staging deployment evidence — 2026-12-29

## Release scope

This is a staging-only verification of the enterprise workspace foundation and current seven-app preview deployment. It is not production approval and does not establish full enterprise readiness.

## Verified repository changes

- PR #114 merged: launch hardening, request IDs, shared audit ledger and related controls.
- PR #123 merged: organization tenancy foundation, OIDC Authorization Code + PKCE code (providers disabled by default), organization audit chain, work orders, invoices, tenant classification and migrations 0042–0046.
- PR #124 merged: lazy-loaded organization workspace inside Amal Core with organization creation, member administration, work orders and invoice lifecycle UI.
- PR #127 merged: staging-only CORS allowlist entry for the Core preview alias.
- Main contains the organization audit export endpoint, chain verification, nested work-order comment isolation tests and fail-closed production release checks.

Main CI and CodeQL passed on exact main commit `104c1cc67c2ed0cd9bb764502db7453e38aa2a80` (runs 52497482771 and 52497482794). Playwright E2E includes mocked authentication and organization-workspace flows; it does not replace real-account acceptance testing.

## Authentication configuration review

- Core Pages preview and production both expose the same Google OAuth client ID. Production Worker has the matching `GOOGLE_CLIENT_ID`; Staging Worker did not. PR #140 adds that same public client ID to `apps/backend/wrangler.toml` for Staging. It is not live until the main-based Staging deployment succeeds, and a real Google account journey is still required.
- Firebase Email/Password preflight passed, but no real account lifecycle test has been run.
- Meta Developer inspection found apps `Amel` and `Amal Consumer Test`; both are in development mode, `public_profile` and `email` are rejected, and contact emails are not verified. The Core Pages project has no `VITE_FACEBOOK_APP_ID`; Production Worker has `FACEBOOK_APP_SECRET` but no matching app ID, while Staging has neither. Facebook sign-in remains blocked; no mismatched app secret was reused.

## D1 staging

- Staging database: `amal-staging`.
- Staging migration ledger contains migrations 0041–0046, including organization workspace and single-owner constraints.
- Production database remains at migration 0040; no production migrations were applied.
- The staging workflow exported and encrypted the main staging D1 backup and the independent Community staging D1 backup before deployment.
- The staging migration and smoke workflow completed successfully on 2026-12-29.

## Worker deployment

- Staging workflow run: [52492243347](https://github.com/gmailkettaf-hue/Amel/actions/runs/52492243347) — success.
- Deployed `amal-backend-staging` and `amal-community-backend-staging`.
- Workflow smoke checks passed for Worker health, API root, anonymous auth rejection, invalid Firebase token rejection and Community auth delegation.
- Firebase preflight accepted the configured public API key and confirmed Email/Password is enabled. This does not prove a real user's verification/reset/session lifecycle.
- Community backend and D1 remain separate from the main Amal backend and D1.

## Restore and transaction-test evidence

- Staging disposable-D1 restore drill run [51447051974](https://github.com/gmailkettaf-hue/Amel/actions/runs/51447051974) passed on 2026-12-23. Its workflow created a fresh encrypted backup, decrypted and checked SQLite integrity/foreign keys, restored into disposable EU D1 and verified it.
- Production disposable-D1 restore drill run [51447324955](https://github.com/gmailkettaf-hue/Amel/actions/runs/51447324955) passed on 2026-12-23. The restore job succeeded; the dependent `deploy-production` job was skipped. No Production deployment occurred.
- These restore runs predate the current Staging migration 0046 state. Repeat Staging restore against the current snapshot before treating recovery readiness as current. The Production schema remains at migration 0040, but its latest restore evidence is still the 2026-12-23 snapshot.
- Isolated transaction workflow [51446802923](https://github.com/gmailkettaf-hue/Amel/actions/runs/51446802923) passed one 1-VU/1-iteration customer-to-artisan lifecycle with 19/19 checks. Recorded HTTP request p95 was 610 ms and end-to-end flow duration was 5.265 seconds. This is a functional smoke, not a concurrent load test or production SLO measurement.

## Seven-app Pages preview

- Pages preview workflow run: [52492470208](https://github.com/gmailkettaf-hue/Amel/actions/runs/52492470208) — success.
- All seven staging preview URLs returned non-empty pages and the cross-origin API checks passed.
- Preview URLs:
  - Core: https://staging.amal-core.pages.dev/
  - Customer: https://staging.amal-customer.pages.dev/
  - Artisan: https://staging.amal-artisan.pages.dev/
  - Admin: https://staging.amal-admin.pages.dev/
  - Reels: https://staging.amal-reels.pages.dev/
  - Advertising: https://staging.amal-advertising.pages.dev/
  - Community: https://staging.amal-community.pages.dev/
- Core Pages preview `VITE_CORE_APP_URL` is now aligned to `https://staging.amal-core.pages.dev/`; the stale `staging-deploy` value was corrected in the Pages preview configuration.
- Preview `VITE_API_BASE_URL` points to the Staging Worker, not Production. The Community app points to the separate Community Staging Worker.
- The deployment was verified through GitHub Actions and Cloudflare Pages deployment stages. Browser-based live-user acceptance was not performed; real Firebase acceptance remains open.

## Production isolation

- Production D1 remains at migration `0040_advertising_admin_activation.sql`; migrations 0041–0046 were not applied to Production.
- Production Workers were not modified by the Staging workflow.
- Core Pages `production_deployments_enabled` remains false; the latest main-branch Pages push was skipped with `production_deployments_disabled`.
- The production release ledger remains `BLOCKED`; no production deployment was triggered.
- R2 has not been enabled. No paid media or observability service was activated. Free-plan observability is enabled only for the two Staging Workers and isolated loadtest Worker at 5% sampling; see `docs/operations/OBSERVABILITY-BASELINE-2026-12-29.md`.

## Remaining enterprise blockers

1. End-to-end tenant isolation is not complete for existing marketplace profiles, requests, quotes, messages, notifications, search, exports, caches, media, outbox consumers and scheduled jobs.
2. No live enterprise OIDC provider has been configured or tested; OIDC remains disabled by default.
3. The D1 audit chain is not an independently immutable archive; separately controlled export and retention remain outstanding.
4. SLOs, alert routing, on-call ownership, incident runbooks and restore/rollback drills need operational evidence. Free-tier Staging/loadtest telemetry is now enabled at 5% sampling, but no traffic baseline has yet been captured.
5. Independent penetration/security review, real-device UAT, load/p95/p99 testing and qualified Algerian legal review remain outstanding.
6. A dedicated real Firebase test account is still required to verify sign-in, email verification, password reset and session lifecycle.
7. Main branch protection and mandatory production Environment approvals must be configured and verified in GitHub Settings.

**Decision: Enterprise production readiness remains BLOCKED.** Staging is prepared for controlled acceptance testing; Production release is not approved.


## Superseding current Staging verification — 2026-12-29 10:37–10:45 UTC

The following results supersede the earlier statements above that called the current-migration Staging restore and 100-VU catalog test outstanding. All three workflows ran against the same main commit `90ae076188abd79a41e54e2ef0299c7b24b31ff4`:

- [Staging deploy](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502396141) — **success**. Both `amal-backend-staging` and `amal-community-backend-staging` deployed; health/API/auth smoke checks passed.
- [Seven-app Pages preview](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502602365) — **success**. All seven preview apps built, deployed and passed URL and cross-origin checks. Firebase public configuration was embedded in Core only. Preview URLs are listed above.
- [100-VU read-only catalog/D1 load](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502602236) — **success**. 23,234 HTTP requests; max VUs 100; overall HTTP p95 280.39 ms; search p95 282.19 ms; HTTP failures 7/23,234 (0.03%); checks 23,226/23,233 (99.96%). The workflow's configured thresholds passed: p95 <1.5 s, HTTP failure rate <1%, checks >99%. The seven transient endpoint-check failures (search 2, items 3, categories 2) are retained in the artifact and do not invalidate the aggregate thresholds, but should be monitored in subsequent runs.
- [Current-snapshot disposable-D1 restore drill](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502602220) — **success**. Created and encrypted a fresh Staging backup, verified/decrypted it, checked SQLite integrity and foreign keys, restored into disposable EU D1 and verified the restored database. Artifact: `amal-staging-restore-drill-backup-52502602220`.
- Exact-SHA [AMAL CI](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502072129) and [CodeQL](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502072217) — **success**.

These results close the current Staging deployment, seven-app preview, 100-VU read-only catalog load and current-snapshot disposable restore evidence tasks. They do not constitute Production release approval, real-user authentication acceptance, a rollback rehearsal, 500/5,000-VU capacity certification, or mobile/low-bandwidth field testing.
