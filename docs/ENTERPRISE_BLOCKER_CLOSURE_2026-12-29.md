# Enterprise blocker closure register — 2026-12-29

**Decision: BLOCKED.** This register distinguishes implemented code from externally verified production controls. No item is marked verified without evidence.

| # | Required gate | Current evidence | Status |
|---|---|---|---|
| 1 | Complete tenant isolation | Organization memberships, organization-scoped work orders/comments/invoices, server-side membership checks, ownership inventory, negative tests for work-order/invoice boundaries. The latest PR adds nested-comment isolation tests. Existing marketplace profiles, service requests, quotes, messages, notifications, catalog/search, Reels/media, exports, caches and asynchronous consumers remain explicitly outside tenant-private certification. | **Partial — not closed** |
| 2 | Live enterprise identity | OIDC Authorization Code + PKCE, issuer/JWKS/signature/audience/nonce/state checks and mocked-provider tests exist. No real enterprise IdP has been configured or exercised; client credentials and lifecycle/deprovisioning evidence are absent. | **Partial — not closed** |
| 3 | Independent audit evidence | Append-only D1 hash chain and verification exist. The latest PR adds a paginated export endpoint that checks the entire chain before export. There is no separately controlled immutable archive, independent retention control or restore evidence. | **Partial — not closed** |
| 4 | Operations and recovery | Staging deployment, encrypted pre-deploy backup and health/auth smoke checks passed. Restore-drill and load-test workflows exist, but no current successful restore/rollback rehearsal, SLO, alert delivery, log/trace retention or on-call ownership evidence was verified. | **Partial — not closed** |
| 5 | Independent security and legal review | No independent penetration test or qualified Algerian review of Laws 18-07/25-11, 18-05 and ANPDP obligations is present. These require qualified external reviewers and cannot be self-certified by code changes. | **Blocked — external review required** |
| 6 | Real Firebase authentication | Staging rejects invalid Firebase tokens. No real test-account journey for sign-in, email verification, password reset and session lifecycle was performed in this session. | **Blocked — real test account and live acceptance required** |
| 7 | Repository governance and production approval | Production deployment workflows require the release ledger and exact-SHA CI/CodeQL and run inside the GitHub `production` Environment. The repository-governance gate remains blocked until the owner verifies main branch rules and Environment reviewer/self-review settings in GitHub Settings; the connected GitHub API cannot inspect or change those settings. | **Blocked — repository owner settings required** |

## Fail-closed changes in this change set

- Adds `docs/commercial-release-approval.json` with all seven gates explicitly blocked and owner approval false.
- Adds `scripts/check-commercial-release.mjs`; production approval requires all seven gates to be marked verified with evidence and an explicit owner approval record.
- Adds a CI self-test for complete, blocked and unapproved release-ledger cases.
- Calls the release gate and exact-SHA CI/CodeQL check before every production deployment path, including unified, backend, Community and legacy Pages redirect workflows.
- Requires successful AMAL CI and CodeQL for the exact release SHA.
- Requires an explicit repository-governance evidence record before release approval; the production Environment must be configured with a required reviewer and self-review prevention in GitHub Settings.
- Adds a paginated organization audit export route; it refuses export if the full hash chain fails verification.
- Adds negative tests for nested work-order comments across organizations and for audit-export access/pagination.

## Production safety

- Do not apply migrations 0041–0046 to production until a compatibility review confirms the current production ledger and source dependencies are aligned.
- Do not enable OIDC or accept enterprise private marketplace data until the relevant gates are verified.
- Do not enable paid Cloudflare observability, R2 or external media services without explicit cost approval.
- Do not mark any gate verified merely to unblock deployment. Evidence must be independently checkable.
- No production deployment is authorized by this register.

## Exact remaining inputs and actions

1. Complete a route/table/job/cache/media/export inventory and tenant-negative tests for every path that will contain enterprise-private data.
2. Supply and configure a real OIDC test provider; run linking, login, revocation and deprovisioning acceptance.
3. Select a separately controlled immutable audit destination and approve its cost/retention model; export and restore a signed checkpoint.
4. Run staging and production disposable restore drills, a rollback rehearsal, representative load tests, define SLOs, enable approved logs/traces/alerts and assign on-call ownership.
5. Obtain independent penetration testing and qualified Algerian legal/privacy/e-commerce review; record the reports and remediation closure.
6. Use a dedicated Firebase test account to verify sign-in, email verification, password reset and session revocation on the real staging domain.
7. Enable GitHub main branch rules and production Environment reviewers/self-review prevention in repository Settings, then record a checkable evidence reference in the release ledger. The connected GitHub API returns 403 for branch-protection inspection, so this cannot be verified from this session.

This is an implementation/evidence register, not a certification or legal opinion.
