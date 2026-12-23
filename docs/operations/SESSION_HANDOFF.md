# AMAL — Session Handoff

> Start every resumed task by checking live `main` HEAD and the latest CI run. This handoff is navigation, not runtime proof.

## Current reconciliation

- **Recorded:** 2026-12-23.
- **Repository:** `gmailkettaf-hue/Amel`; branch `main`.
- **Purpose:** reconcile major contradictions between Constitution v6.14, accepted ADRs, source, workflows and status documentation.
- **Changes committed in this reconciliation:**
  - `CONSTITUTION.md`: clarified one Worker codebase versus isolated per-environment D1 databases; marked Display as a future concept, not a seventh implemented app; recorded the 13 implemented backend modules versus the 14-domain target; corrected the stale current-inventory description in the target repository tree and version reference.
  - `apps/backend/wrangler.toml`: added Advertising Pages origin to staging, production and loadtest CORS allowlists. **Source only; remote Workers not deployed by this edit.**
  - `.github/workflows/deploy-frontends.yml`: shared workspace changes now trigger Core rebuild; comment now states Core is the default entry, not the exclusive way to access apps.
  - ADR-007/ADR-009, Decision Log, Project State, Release Readiness and Maintainability Hardening docs reconciled to live source and explicit evidence labels.
- **Verified source inventory:** six frontend packages; 13 backend modules with public entry points and module docs; Jobs & Recruitment absent; no Display package.
- **Known remaining contradictions/gaps (not fixed yet):**
  1. Only Core has PWA manifest/SW assets, and Core's SW uses a fixed cache key and unconditional `skipWaiting`, not ADR-009's safe versioned cache/rollback contract. Five apps lack verified PWA implementation.
  2. Core, Reels and Advertising lack app-level Vitest scripts; Customer, Artisan and Admin have them.
  3. Customer+Artisan and Advertising+Admin deployments are grouped in single jobs, while ADR-007 calls for independent deployment pipelines. Split jobs/workflows or obtain explicit approval to narrow ADR-007.
  4. Staging CORS preflight passed for all five frontend origins and rejected an untrusted origin (run 51337069471, SHA `4841f9bccedafeefb7fe07dadf2521e85e5a4a58`); production CORS remains unverified until an authorized production Worker deployment.
  5. Jobs & Recruitment remains planned; implement only after domain/API/data ownership design.
  6. OTP provider, edge rate limiting, external alert delivery and media provider remain release gates.
- **CI:** latest run must be rechecked for the final handoff SHA; no pending run may be called successful.
- **Safety:** no D1 schema/data mutation, production Worker deployment, paid provisioning, secrets or unrelated Worker changes were made in this reconciliation.
- **Next action:** complete CI for the latest main SHA, then resolve the remaining PWA and pipeline-independence gaps with tests before any production rollout.

## Canonical references

- `CONSTITUTION.md` — product/architecture authority.
- `docs/operations/PROJECT_STATE.md` — reconciled live inventory.
- `docs/maintainability-hardening.md` — ordered gap register and acceptance criteria.
- `docs/operations/DECISION_LOG.md` — historical decisions plus reconciliation note.
- `docs/operations/AI_WORK_PROTOCOL.md` — evidence and safety protocol.

## Current handoff

Continue the reconciliation from the latest `main` HEAD; validate every change against Constitution v6.14 and record only evidence-backed completion.

**Goal:** eliminate implementation/documentation contradictions and close the highest-priority required gaps without production-risk changes.

**Tests:** inspect the exact-SHA GitHub Actions run; execute typecheck, lint, architecture validation, unit/integration, E2E and workspace builds through CI.

**Next single action:** repair the context-validation markers that caused the latest AMAL CI run to fail, then re-run CI on the resulting commit.
