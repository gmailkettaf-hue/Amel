# Amal engineering excellence scorecard

**Baseline:** `b63b881576b603105d84a5c291ef3d4570265018`  
**Last checked:** 2026-12-29  
**Rule:** Status is evidence-based. `Partial` and `Blocked` are not accepted as complete. Re-evaluate against the exact release SHA before each release.

| Area | Baseline status | Evidence / remaining work |
|---|---|---|
| Main CI | Pass on baseline | AMAL CI run 52492074532 succeeded on baseline SHA |
| CodeQL | Pass on baseline | CodeQL run 52492074527 succeeded on baseline SHA |
| Architecture validation | Implemented | `scripts/validate-architecture.ts`; rerun on candidate SHA |
| Organization schema foundation | Partial | Migrations 0042–0046 and tenant-owned workspace tables exist; full marketplace path isolation is not established |
| Tenant data inventory | Partial | Table classification exists; every route, join, queue, cache, export, media and scheduled job still needs traceability |
| Cross-tenant security | Partial | Organization negative tests exist for selected nested resources and audit export; not every tenant-owned path is covered |
| OIDC | Partial / not live-accepted | Flow foundation exists; provider is disabled by default and a real IdP journey is not evidenced |
| Firebase Email/Password | Partial / live acceptance blocked | ADR-013 and mocked E2E coverage merged; dedicated real staging-account journey remains unverified |
| Google sign-in | Partial / live acceptance required | Previously configured; re-run real staging sign-in acceptance on current Core preview |
| Facebook sign-in | Blocked | Meta credentials and live journey are incomplete; do not label operational |
| Audit trail | Partial | Append-only D1 foundation, organization chain and paginated export exist; complete event coverage and independently controlled immutable archive are not proven |
| API contracts and errors | Partial | ValidateInput and shared error foundations exist; full cross-module contract coverage and uniform error envelope require verification |
| Idempotency | Partial | Foundation exists; prove coverage for every critical mutation and retry path |
| Operational observability | Partial | Request IDs and structured foundations exist; SLO, alert delivery, p95/p99 and incident drills need measured evidence |
| Restore / rollback | Partial | Staging and production restore workflows exist; record successful drills against exact candidate SHA; rollback rehearsal evidence required |
| Performance | Partial | Previous gzip bundle sizes are within configured ceilings; real-device cold-load, slow-network, p95/p99 and before/after measurements are missing |
| Seven-app quality | Partial | App tests exist; complete checklist and E2E evidence for each app are required |
| Main branch protection | Blocked | GitHub reports `protected: false`; connected GitHub integration cannot administer branch protection settings |
| Production environment reviewers | Unverified | Verify repository Environment protection and required reviewers in GitHub settings |
| Independent penetration test | Blocked externally | Requires qualified independent tester and remediation retest |
| Algerian legal/privacy review | Blocked externally | Requires qualified legal/privacy review; code cannot certify legal compliance |
| Production release | Blocked by gates | Production remains manual and requires exact-SHA CI/CodeQL, successful restore drill and release ledger approval |

## Release acceptance
- [ ] Every critical path CP-01–CP-10 has success and negative tests.
- [ ] Every app passes `APP-QUALITY-CHECKLIST.md` with recorded evidence.
- [ ] API contract and error-shape tests cover all public modules.
- [ ] Tenant isolation is proven across all resources accepted as organization-private.
- [ ] Real Firebase and OIDC journeys pass in Staging.
- [ ] Audit coverage, integrity verification and archive controls are independently reviewed.
- [ ] SLOs, alert delivery, restore and rollback drills have recorded outcomes.
- [ ] Real-device and constrained-network performance results meet agreed budgets.
- [ ] Branch protection and production environment reviewers are verified.
- [ ] Independent security and legal reviews are complete.
- [ ] Release ledger references the exact commit and all evidence.

## Status vocabulary
- **Pass:** independently reproducible evidence exists for the exact commit.
- **Partial:** implementation or selected tests exist, but coverage/evidence is incomplete.
- **Blocked:** an external permission, credential, qualified reviewer or owner decision is required.
- **Not started:** no implementation evidence has been found.
