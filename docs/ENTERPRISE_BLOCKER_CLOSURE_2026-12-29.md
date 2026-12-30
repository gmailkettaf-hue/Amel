# Enterprise blocker closure register — 2026-12-29

**Decision: BLOCKED.** This register distinguishes implemented code from externally verified production controls. No item is marked verified without evidence.

| # | Required gate | Current evidence | Status |
|---|---|---|---|
| 1 | Complete tenant isolation | Organization memberships, organization-scoped work orders/comments/invoices, server-side membership checks, ownership inventory, and negative tests for work-order/invoice/nested-comment boundaries exist in main. Existing marketplace profiles, service requests, quotes, messages, notifications, catalog/search, Reels/media, exports, caches and asynchronous consumers remain explicitly outside tenant-private certification. | **Partial — not closed** |
| 2 | Live enterprise identity | OIDC Authorization Code + PKCE, issuer/JWKS/signature/audience/nonce/state checks and mocked-provider tests exist. No real enterprise IdP has been configured or exercised; client credentials and lifecycle/deprovisioning evidence are absent. Google social-auth Staging config is being corrected by adding the existing production/Core client ID to Wrangler; a real Google test-account journey remains outstanding. | **Partial — not closed** |
| 3 | Independent audit evidence | Append-only D1 hash chain and verification exist. Main contains a paginated organization audit export endpoint that verifies the full chain before export. There is no separately controlled immutable archive, independent retention control or restore evidence. | **Partial — not closed** |
| 4 | Operations and recovery | Staging deployment, encrypted pre-deploy backup and health/auth smoke checks passed. Free-tier Workers logs/traces/issues are enabled on Staging and isolated loadtest at 5% sampling, with query-string redaction; the account is on the Free plan (500,000,000 bytes/day); Free stops ingestion at the daily limit and does not bill overage, with seven-day retention. A 15-minute sampled telemetry query returned no events, so traffic/latency/error baselines are not established. Staging and Production disposable-D1 restore drills passed; a rollback rehearsal, SLO, alert delivery, production telemetry and on-call ownership remain unverified. | **Partial — not closed** |
| 5 | Independent security and legal review | No independent penetration test or qualified Algerian review of Laws 18-07/25-11, 18-05 and ANPDP obligations is present. These require qualified external reviewers and cannot be self-certified by code changes. | **Blocked — external review required** |
| 6 | Real Firebase authentication | Staging rejects invalid Firebase tokens; Firebase preflight accepts the configured public key and confirms Email/Password is enabled. No real test-account journey for Firebase sign-in, email verification, password reset and session lifecycle was performed; Google and Facebook social sign-in also lack live-account acceptance. | **Blocked — real test account and live acceptance required** |
| 7 | Repository governance and production approval | Production deployment workflows require the release ledger and exact-SHA CI/CodeQL and run inside the GitHub `production` Environment. The repository-governance gate remains blocked until the owner verifies main branch rules and Environment reviewer/self-review settings in GitHub Settings; the connected GitHub API returns 403 for branch-protection inspection and cannot administer those settings. | **Blocked — repository owner settings required** |

## Controls present in main

- The enterprise release ledger keeps enterprise gates explicitly blocked and enterprise owner approval false.
- The release checker validates marketplace and enterprise profiles separately. Marketplace does not require the three enterprise-only gates; enterprise requires all marketplace gates plus tenant isolation, live enterprise identity and audit-export controls.
- Both profiles require their own explicit owner approval and non-empty evidence for every required gate.
- CI self-tests complete, blocked, and unapproved cases for both profiles, including rejection of missing enterprise-only gates under the enterprise profile.
- Production deployment workflows invoke the release gate and exact-SHA CI/CodeQL check before deployment.
- A paginated organization audit export route refuses export if the full hash chain fails verification.

## Production safety

- Do not apply migrations 0041–0046 to production until a compatibility review confirms the current production ledger and source dependencies are aligned.
- Do not enable OIDC or accept enterprise private marketplace data until the relevant enterprise gates are verified.
- Do not enable paid Cloudflare observability/export destinations, paid transcoding or external media services without explicit cost approval.
- Do not mark any gate verified merely to unblock deployment. Evidence must be independently checkable.
- No production deployment is authorized by this register.

## Exact remaining inputs and actions

1. Complete a route/table/job/cache/media/export inventory and tenant-negative tests for every path that will contain enterprise-private data.
2. Supply and configure a real OIDC test provider; run linking, login, revocation and deprovisioning acceptance.
3. Select a separately controlled immutable audit destination and approve its cost/retention model; export and restore a signed checkpoint.
4. Complete a Worker rollback rehearsal, representative concurrent load tests, SLO definition, approved alert routing, on-call ownership and incident drill.
5. Obtain independent penetration testing and qualified Algerian legal/privacy/e-commerce review; record the reports and remediation closure.
6. Use a dedicated Firebase test account to verify registration, sign-in, email verification, password reset and session revocation on the real staging domain.
7. Enable GitHub main branch rules and production Environment reviewers/self-review prevention in repository Settings, then record a checkable evidence reference in the release ledger.

This is an implementation/evidence register, not a certification or legal opinion.

## Current Staging evidence update — 2026-12-29

The current Staging evidence tasks are complete on exact commit `90ae076188abd79a41e54e2ef0299c7b24b31ff4`:

- Staging Worker deployment: [run 52502396141](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502396141) — success.
- Seven-app Pages preview deployment and URL/CORS checks: [run 52502602365](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502602365) — success.
- 100-VU read-only catalog/D1 load: [run 52502602236](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502602236) — success; 23,234 requests, p95 280.39 ms, 0.03% HTTP failures, 99.96% checks; configured thresholds passed.
- Current-snapshot encrypted Staging backup and disposable EU D1 restore drill: [run 52502602220](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502602220) — success, including SQLite integrity and foreign-key checks.
- Exact-SHA AMAL CI [run 52502072129](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502072129) and CodeQL [run 52502072217](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502072217) — success.

This closes the current Staging deployment, current-snapshot restore and 100-VU catalog test evidence items. The Operations gate remains partial/blocked because rollback rehearsal, accountable on-call ownership, production alerting and incident drill remain outstanding. The seven app previews are automated deployment/smoke evidence, not human browser UAT.

## Release-profile separation — 2026-12-30

The previous checker applied enterprise tenant-isolation, live OIDC and immutable audit-archive requirements to every production workflow. That incorrectly coupled marketplace launch to enterprise sale readiness. The checker now has two profiles: marketplace is the default and keeps all marketplace safety, operations, legal/security, Firebase, governance, abuse-control, media/Reels, PWA and user-acceptance gates; enterprise adds tenant isolation, live enterprise identity and audit-export requirements.

The marketplace ledger remains **BLOCKED**: its required evidence is incomplete and marketplace owner approval remains false. The enterprise ledger also remains **BLOCKED**. This correction changes gate classification only; it does not certify, approve or deploy either release.
