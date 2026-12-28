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
