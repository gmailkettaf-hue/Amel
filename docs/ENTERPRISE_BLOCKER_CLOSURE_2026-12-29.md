# Enterprise blocker closure register — 2026-12-29

**Decision: BLOCKED.** This register distinguishes implemented code from externally verified production controls. No item is marked verified without evidence.

| # | Required gate | Current evidence | Status |
|---|---|---|---|
| 1 | Complete tenant isolation | Organization memberships, organization-scoped work orders/comments/invoices, server-side membership checks, ownership inventory, and negative tests for work-order/invoice/nested-comment boundaries exist in main. Existing marketplace profiles, service requests, quotes, messages, notifications, catalog/search, Reels/media, exports, caches and asynchronous consumers remain explicitly outside tenant-private certification. | **Partial — not closed** |
| 2 | Live enterprise identity | OIDC Authorization Code + PKCE, issuer/JWKS/signature/audience/nonce/state checks and mocked-provider tests exist. No real enterprise IdP has been configured or exercised; client credentials and lifecycle/deprovisioning evidence are absent. Google social-auth Staging config is being corrected by adding the existing production/Core client ID to Wrangler; a real Google test-account journey remains outstanding. | **Partial — not closed** |
| 3 | Independent audit evidence | Append-only D1 hash chain and verification exist. Main contains a paginated organization audit export endpoint that verifies the full chain before export. There is no separately controlled immutable archive, independent retention control or restore evidence. | **Partial — not closed** |
| 4 | Operations and recovery | Staging deployment, encrypted pre-deploy backup and health/auth smoke checks passed. Free-tier Workers logs/traces/issues are now enabled on both Staging Workers and the isolated loadtest Worker at 5% sampling, with query-string redaction; the account is on the Free plan (500,000,000 bytes/day); Free stops ingestion at the daily limit and does not bill overage, with seven-day retention. A 15-minute sampled telemetry query returned no events, so traffic/latency/error baselines are not established. Staging and Production disposable-D1 restore drills passed on 2026-12-23 (runs 51447051974 and 51447324955; Production deploy job skipped), and the current Staging migration snapshot was successfully restored into disposable EU D1 on 2026-12-29 (run 52502602220). A rollback rehearsal, SLO, alert delivery, production telemetry and on-call ownership remain unverified. | **Partial — not closed** |
| 5 | Independent security and legal review | No independent penetration test or qualified Algerian review of Laws 18-07/25-11, 18-05 and ANPDP obligations is present. These require qualified external reviewers and cannot be self-certified by code changes. | **Blocked — external review required** |
| 6 | Real Firebase authentication | Staging rejects invalid Firebase tokens; Firebase preflight accepts the configured public key and confirms Email/Password is enabled. No real test-account journey for Firebase sign-in, email verification, password reset and session lifecycle was performed; Google and Facebook social sign-in also lack live-account acceptance. Meta app inspection found `Amel` and `Amal Consumer Test` in development mode, with `public_profile`/`email` rejected and no Facebook app ID configured in Core Pages. Production has a `FACEBOOK_APP_SECRET` binding but no corresponding app ID; Staging has neither. | **Blocked — real test account and live acceptance required** |
| 7 | Repository governance and production approval | Production deployment workflows require the release ledger and exact-SHA CI/CodeQL and run inside the GitHub `production` Environment. The repository-governance gate remains blocked until the owner verifies main branch rules and Environment reviewer/self-review settings in GitHub Settings; the connected GitHub API returns 403 for branch-protection inspection and cannot administer those settings. | **Blocked — repository owner settings required** |

## Controls present in main

- `docs/commercial-release-approval.json` keeps all seven gates explicitly blocked and owner approval false.
- `scripts/check-commercial-release.mjs` requires all seven gates to be verified with evidence and an explicit owner approval record before production approval.
- CI self-tests the complete, blocked and unapproved release-ledger cases.
- Production deployment workflows call the release gate and exact-SHA CI/CodeQL check before deployment, including unified, backend, Community and legacy Pages redirect paths.
- A paginated organization audit export route refuses export if the full hash chain fails verification.
- Negative tests cover nested work-order comment isolation and audit-export access/pagination.
- Main CI run `52497482771` and CodeQL run `52497482794` both passed on exact main commit `104c1cc67c2ed0cd9bb764502db7453e38aa2a80`.

## Production safety

- Do not apply migrations 0041–0046 to production until a compatibility review confirms the current production ledger and source dependencies are aligned.
- Do not enable OIDC or accept enterprise private marketplace data until the relevant gates are verified.
- Do not enable paid Cloudflare observability/export destinations, R2 or external media services without explicit cost approval. Existing Staging/loadtest observability is limited to the account's Free plan and 5% sampling.
- Do not mark any gate verified merely to unblock deployment. Evidence must be independently checkable.
- No production deployment is authorized by this register.

## Exact remaining inputs and actions

1. Complete a route/table/job/cache/media/export inventory and tenant-negative tests for every path that will contain enterprise-private data.
2. Supply and configure a real OIDC test provider; run linking, login, revocation and deprovisioning acceptance.
3. Select a separately controlled immutable audit destination and approve its cost/retention model; export and restore a signed checkpoint.
4. The current-migration Staging disposable restore drill passed on 2026-12-29 (run 52502602220); run a Worker rollback rehearsal and representative concurrent load tests, define SLOs, configure approved alert routing and assign on-call ownership. The 2026-12-23 Production disposable restore drill passed; no Production deployment occurred. Staging/loadtest sampled logs and traces are already enabled; Production telemetry remains disabled.
5. Obtain independent penetration testing and qualified Algerian legal/privacy/e-commerce review; record the reports and remediation closure.
6. Use a dedicated Firebase test account to verify sign-in, email verification, password reset and session revocation on the real staging domain.
7. Enable GitHub main branch rules and production Environment reviewers/self-review prevention in repository Settings, then record a checkable evidence reference in the release ledger. The connected GitHub API returns 403 for branch-protection inspection, so this cannot be verified from this session.

This is an implementation/evidence register, not a certification or legal opinion.


## Current Staging evidence update — 2026-12-29

The current Staging evidence tasks are now complete on exact commit `90ae076188abd79a41e54e2ef0299c7b24b31ff4`:

- Staging Worker deployment: [run 52502396141](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502396141) — success.
- Seven-app Pages preview deployment and URL/CORS checks: [run 52502602365](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502602365) — success.
- 100-VU read-only catalog/D1 load: [run 52502602236](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502602236) — success; 23,234 requests, p95 280.39 ms, 0.03% HTTP failures, 99.96% checks; configured thresholds passed.
- Current-snapshot encrypted Staging backup and disposable EU D1 restore drill: [run 52502602220](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502602220) — success, including SQLite integrity and foreign-key checks.
- Exact-SHA AMAL CI [run 52502072129](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502072129) and CodeQL [run 52502072217](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502072217) — success.

This closes the current Staging deployment, current-snapshot restore and 100-VU catalog test evidence items. The Operations gate remains **Partial / blocked** because no Worker rollback rehearsal, accountable on-call owner and acknowledgement test, real traffic baseline, independent incident drill, Production alerting, or representative 500/5,000-VU capacity evidence exists. Production telemetry remains disabled. The seven app previews are automated deployment/smoke evidence, not human browser UAT.
