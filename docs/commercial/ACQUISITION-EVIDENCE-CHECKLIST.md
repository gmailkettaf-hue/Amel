# AMAL Acquisition Evidence Pack

Use this checklist before presenting AMAL as an acquisition-ready software asset.

## Source and engineering
- [ ] Exact main commit SHA and release tag.
- [ ] Current CI runs for that SHA: typecheck, lint, architecture, unit/integration, E2E and all builds.
- [ ] Open/closed PR inventory and rationale for each unmerged change.
- [ ] Architecture diagram and module ownership map.
- [ ] Database schema and migration ledger per environment.
- [ ] Known defects and deferred decisions.
- [ ] Dependency/license inventory and software bill of materials.
- [ ] Security review and secrets-handling evidence.

## Operations
- [ ] Worker/Pages project inventory and deployment IDs.
- [ ] Environment variable names and binding inventory (never secret values).
- [ ] D1 backup/restore evidence and recovery runbook.
- [ ] Logs, traces, alerts and incident response.
- [ ] DNS, domains, OAuth authorized origins and Firebase configuration.
- [ ] Service provider list, monthly/usage costs and free-tier ceilings.
- [ ] Explicit statement of disabled providers and paid features.

## Product
- [ ] Current screenshots and demo recording tied to exact build.
- [ ] UAT report with real testers and pass/fail evidence.
- [ ] Feature matrix: implemented, partial, blocked, planned.
- [ ] Accessibility and mobile performance results.
- [ ] User, activity and revenue metrics only where independently evidenced.

## Legal and ownership
- [ ] Founder/contractor IP assignments.
- [ ] Brand/logo and trademark rights.
- [ ] Domain ownership and transferability.
- [ ] Cloudflare, GitHub, Firebase, Paddle and other account transfer/novation feasibility.
- [ ] Data controller/processor roles and privacy/legal counsel sign-off.
- [ ] Third-party licenses, terms and data-processing agreements.
- [ ] Personal-data transfer/deletion plan at closing.

## Deal handover
- [ ] Source escrow or repository transfer plan.
- [ ] Credential rotation and least-privilege buyer access.
- [ ] Production cutover and rollback plan.
- [ ] Support/transition period and scope.
- [ ] Explicit exclusions: no users/revenue/market traction claims unless evidenced.


## Staging evidence recorded — 2026-12-28

Verified:
- Staging main and Community Worker deployment and health/auth smoke checks (workflow run `52410330526`).
- Encrypted backup artifact for the existing staging D1 database.
- Community staging D1 creation and migration.
- Seven Pages preview deployments and HTTP availability checks (workflow run `52410502521`).
- Core/Community CORS preflights and Firebase Email/Password provider/API-key preflight from the staging Core origin.
- Automated code validation, Playwright E2E, all-workspace builds, PWA checks and CodeQL on the merged application-code PR.

Still not evidenced:
- Restore drill from the encrypted D1 backup.
- Real owner-account sign-in, email verification and password-reset delivery.
- Human UAT, real-device PWA lifecycle acceptance, and production performance measurements.
- Demo recording/screenshots tied to the staging build.
- Legal counsel sign-off, domain ownership, full media lifecycle and paid-provider cost review.
