# Amal engineering excellence scorecard

**Baseline:** `104c1cc67c2ed0cd9bb764502db7453e38aa2a80`  
**Last checked:** 2026-12-29  
**Rule:** Status is evidence-based. `Partial` and `Blocked` are not accepted as complete. Re-evaluate against the exact release SHA before each release.

| Area | Baseline status | Evidence / remaining work |
|---|---|---|
| Main CI | Pass on baseline | AMAL CI run 52497482771 succeeded on exact baseline SHA |
| CodeQL | Pass on baseline | CodeQL run 52497482794 succeeded on exact baseline SHA |
| Architecture validation | Implemented | `scripts/validate-architecture.ts`; executed by the passing CI workflow |
| Organization schema foundation | Partial | Migrations 0042–0046 and tenant-owned workspace tables exist in Staging; Production remains at 0040; full marketplace path isolation is not established |
| Tenant data inventory | Partial | Table classification exists; every route, join, queue, cache, export, media and scheduled job still needs traceability |
| Cross-tenant security | Partial | Main contains negative tests for selected nested resources and audit export; not every tenant-owned path is covered |
| OIDC | Partial / not live-accepted | Flow foundation exists; provider is disabled by default and a real IdP journey is not evidenced |
| Firebase Email/Password | Partial / live acceptance blocked | ADR-013 and mocked E2E coverage are in main; dedicated real staging-account journey remains unverified |
| Google sign-in | Partial / live acceptance required | Production and Core Pages share the configured client ID; Staging Worker was missing `GOOGLE_CLIENT_ID`. This PR adds the same public client ID to Staging Wrangler; deploy and real Google-account acceptance remain pending |
| Facebook sign-in | Blocked | Meta apps `Amel` and `Amal Consumer Test` remain in development mode; `public_profile` and `email` are rejected, `openid` is live, contact emails are unverified, and the Core Pages app config has no Facebook app ID. Production Worker has an unpaired `FACEBOOK_APP_SECRET`; Staging has neither ID nor secret. No live journey is possible until the correct app ID/secret and Meta review/configuration are supplied |
| Audit trail | Partial | Append-only D1 foundation, organization chain and paginated export exist; complete event coverage and independently controlled immutable archive are not proven |
| API contracts and errors | Partial | ValidateInput and shared error foundations exist; full cross-module contract coverage and uniform error envelope require verification |
| Idempotency | Partial | Foundation exists; prove coverage for every critical mutation and retry path |
| Operational observability | Partial | Free-tier Cloudflare Workers observability is enabled on Staging and loadtest at 5% sampling with query-string redaction. The 10:00–10:15 UTC sampled query returned no events, so there is no measured traffic baseline; SLOs, alert routing, on-call ownership and Production telemetry remain outstanding |
| Restore / rollback | Partial | Disposable-D1 restore drills for Staging and Production both passed on 2026-12-23 (runs 51447051974 and 51447324955; the Production deploy job was skipped). Staging has since advanced to migration 0046, so restore must be repeated against the current snapshot; rollback rehearsal remains unverified |
| Performance | Partial | CI enforces per-app gzip JavaScript budgets. Isolated transaction workflow 51446802923 passed one 1-VU/1-iteration lifecycle (19/19 checks, HTTP request p95 610 ms, full-flow 5.265 s); this is a functional smoke, not a load test. Concurrent load, real-device, constrained-network and p95/p99 baselines remain missing |
| Seven-app quality | Partial | Seven Pages previews and CI app checks passed; complete app-by-app UAT evidence is still required |
| Main branch protection | Blocked | GitHub reports `protected: false`; connected GitHub integration cannot administer branch protection settings |
| Production environment reviewers | Unverified | Verify repository Environment protection and required reviewers in GitHub settings |
| Independent penetration test | Blocked externally | Requires qualified independent tester and remediation retest |
| Algerian legal/privacy review | Blocked externally | Requires qualified legal/privacy review; code cannot certify legal compliance |
| Production release | Blocked by gates | Release ledger remains `BLOCKED`; Core Pages production deployments are disabled; Production D1 remains at migration 0040 |

## Verified staging evidence

- Staging Worker deployment: run 52492243347 succeeded.
- Seven-app Pages preview deployment: run 52492470208 succeeded; all seven staging URLs and cross-origin API checks passed.
- Staging D1 has migrations 0041–0046; Production D1 remains at 0040.
- Core Pages preview `VITE_CORE_APP_URL` is aligned to `https://staging.amal-core.pages.dev/`.
- Firebase preflight confirmed the public API key is accepted and Email/Password is enabled; this is not a substitute for a real verified-user journey.
- Cloudflare account plan is Free with a 500,000,000-byte daily observability allowance; Free stops ingesting at the limit and has seven-day retention, with no paid overage. Staging and loadtest telemetry use 5% sampling, query-string redaction, persisted logs/traces, invocation logs disabled and real-time issue detection. Production telemetry remains disabled.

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


## Current Staging evidence update — 2026-12-29

Current main commit: `90ae076188abd79a41e54e2ef0299c7b24b31ff4`.

- AMAL CI [52502072129](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502072129) — pass.
- CodeQL [52502072217](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502072217) — pass.
- Staging Workers [52502396141](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502396141) — pass.
- Seven-app Pages preview [52502602365](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502602365) — pass.
- 100-VU catalog/D1 load [52502602236](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502602236) — pass: 23,234 HTTP requests, p95 280.39 ms, 0.03% HTTP failures, 99.96% checks.
- Current-snapshot disposable-D1 restore [52502602220](https://github.com/gmailkettaf-hue/Amel/actions/runs/52502602220) — pass, including integrity/foreign-key checks.

The current Staging load and restore evidence is now present. Performance remains Partial because only the read-only 100-VU Staging catalog profile has been exercised; 500/5,000-VU capacity, real-device, constrained-network and mobile field results remain outstanding. Recovery remains Partial because Worker rollback rehearsal and Production recovery evidence for the current Production schema have not been freshly exercised. Real Firebase user journeys, full app UAT, tenant isolation, OIDC, governance and independent legal/security reviews remain open.
