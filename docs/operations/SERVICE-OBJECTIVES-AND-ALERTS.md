# Amal service objectives and alert policy

**Status:** Provisional engineering objectives for Staging validation. Not a Production SLO commitment.  
**Prepared:** 2026-12-29  
**Production:** No Production telemetry, paging destination or deployment was enabled by this document.

## 1. Candidate service objectives

| Signal | Candidate objective | Measurement / guard |
|---|---:|---|
| API availability | ≥99.5% monthly | Successful non-expected responses / eligible requests; exclude intentional 4xx business outcomes |
| API latency | p95 ≤1.5 s | Read-only catalog/search endpoints under the approved 100-VU Staging profile |
| API tail latency | p99 ≤3 s | Same workload; establish only after enough samples |
| HTTP 5xx rate | <1% | Minimum sample volume required before evaluating a window |
| Catalog checks | ≥99% | k6 business checks under 100-VU read-only test |
| Transaction lifecycle | p95 ≤10 s | Functional smoke only; one VU is not a concurrency SLO |
| Backup recovery | 100% successful disposable restore | Latest Staging backup and current migration snapshot |
| Queue dead-letter backlog | 0 untriaged critical events | Alert on any sustained non-zero critical DLQ backlog |

These are initial targets derived from the current Staging test thresholds and engineering expectations. They must be compared with actual traffic and reviewed before being adopted as contractual Production SLOs. Do not claim the objectives are met based on one-VU smoke tests or an empty sampled telemetry query.

## 2. Current automated coverage

- Main CI runs typecheck, lint, dependency audit, architecture/migration validation, unit/integration tests, E2E, builds, gzip budgets and PWA checks.
- After a successful main-based Staging deployment, the repository workflows run a disposable-D1 restore drill and a read-only catalog/D1 test at 100 VUs.
- The catalog test already enforces HTTP error rate below 1%, overall p95 below 1.5 seconds, search p95 below 1.5 seconds and checks above 99%.
- The separate 500-VU/5,000-VU capacity profile remains manual-only and requires an explicit operational decision.
- Staging and isolated loadtest Workers have free-plan observability with 5% sampling, query-string redaction, persisted sampled logs/traces and Cloudflare Issues. The Free allowance is finite and ingestion stops at the cap; there is no paid overage enabled.
- A repository workflow creates/deduplicates GitHub incident issues when the Staging deploy, catalog load test or restore drill fails.

## 3. Alert conditions to operationalize

1. **Deployment/recovery:** any failed Staging deployment, catalog load test or restore drill creates/updates a GitHub incident issue automatically.
2. **Availability:** three consecutive failed health checks should open an incident.
3. **Server errors:** 5xx rate above 1% over five minutes, only when the request sample minimum is met.
4. **Latency:** p95 above 1.5 seconds over five minutes, only when the sample minimum is met.
5. **Database:** sustained D1 failures, migration mismatch or failed restore validation.
6. **Security:** Cloudflare issue groups for repeated 5xx, uncaught exceptions or security-relevant anomalies require triage and a documented disposition.
7. **Capacity:** observability quota nearing the Free daily cap requires reducing sampling or pausing nonessential telemetry before the cap; do not enable paid ingestion automatically.

The GitHub issue route is a repository-level notification, not a pager. An accountable on-call owner, acknowledgement target, escalation channel and coverage schedule remain to be assigned.

## 4. Measurement rules

- Record exact commit SHA, Worker version, environment, test profile and UTC window with every result.
- Report request count, 4xx/5xx split, p50/p95/p99, CPU time, D1 latency and test-check rate.
- Do not calculate or publish a percentile when the sample count is too small to be meaningful.
- Separate expected business 4xx responses (for example, authorization denials and duplicate submissions) from unexpected server errors.
- Compare the same routes and workload before/after performance changes.
- Include cold mobile load, low-bandwidth and real-device measurements before claiming the mobile performance objective is met.
- Keep Production and Staging telemetry, secrets, D1 databases and alert channels separate.

## 5. Remaining operations acceptance

- Capture a real Staging traffic baseline after the main-based deployment and inspect the new Cloudflare Issues/log/trace evidence.
- Confirm the current-migration Staging restore drill passes and record restore duration and integrity checks.
- Run and record the approved 100-VU catalog load test; do not infer capacity beyond the tested profile.
- Rehearse Worker rollback independently of D1 restore.
- Assign the accountable operations/on-call owner and confirm GitHub issue notifications are received and acknowledged.
- Review the provisional objectives against actual measurements; revise thresholds with recorded rationale.
- Production telemetry and alerting require a separate cost/privacy review and explicit Production release approval.

Until these steps are evidenced, the operations release gate remains blocked.
