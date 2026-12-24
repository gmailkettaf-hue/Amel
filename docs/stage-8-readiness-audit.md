# AMAL — Stage 8 Application and Remaining-Function Readiness Audit

**Audit date:** 2026-12-24  
**Repository:** `gmailkettaf-hue/Amel`  
**Branch:** `main`  
**Scope:** final readiness review of the six deployable applications, remaining backend/product functions, CI/deployment paths, and known release blockers.

## Status

**PARTIAL — not release-ready and not closed.**

This stage is a source/configuration and GitHub evidence review. It does not certify runtime behavior where the required current-commit checks have not run.

## Verified application inventory

Six independent frontend applications exist:

- Core
- Customer
- Artisan
- Reels
- Advertising
- Admin

Each has its own package and build script. Customer, Artisan, and Admin currently declare Vitest test scripts and test configuration. Core, Reels, and Advertising do not declare app-level test scripts/configuration in their package manifests. This is a measurable test-parity gap, not proof that those applications are defective.

The root workspace exposes development commands for all six applications, workspace-wide typecheck/build, architecture validation, and Playwright E2E. The presence of a command is not evidence that it passed on the current commit.

## Backend/function readiness

- Thirteen backend business modules are present with module ownership documentation and public entry points.
- Jobs & Recruitment remains a planned target; no `apps/backend/src/modules/jobs` implementation was found in the reviewed inventory.
- The current function inventory records unresolved lifecycle coverage in Requests, Customers, Artisans, Reviews, Messaging, Notifications, and Admin. These gaps must be resolved only against approved product contracts; do not invent cancellation, hide/mute, moderation, or deletion semantics.
- Quotes and Services idempotency has source implementation, but runtime verification and the complete business workflow remain outstanding.

## CI and deployment findings

### Fixed in this stage

The manual-only Staging Worker workflow had a job-level condition requiring `github.event.workflow_run.conclusion == 'success'`, despite being triggered by `workflow_dispatch`. A manual dispatch does not supply `workflow_run`, so the job would be skipped.

Corrected `.github/workflows/deploy-staging.yml` to:
- run for its declared manual `workflow_dispatch` trigger;
- check out the exact manually dispatched commit via `github.sha`;
- name the backup artifact with the current workflow run ID rather than a missing workflow-run ID.

The updated workflow file was re-fetched from `main` and its contents verified. No deployment was triggered.

### Still unverified / blocked

- The latest successful isolated transaction lifecycle run observed during this audit was run `51634269204`, on commit `ea7e9fbf29da6fb3fec907c7152c3ce391176d39`, not the current `main` head. It is useful historical evidence, not current-head verification.
- No successful full CI/build/test result for the current `main` head was established during this audit.
- Core, Reels, and Advertising need meaningful app-level component/interaction tests and all six apps need app-specific smoke/E2E coverage.
- The Staging Pages workflow contains build-output assertions for all six app destinations and API URL injection, but it was not run as part of this audit.
- The main branch currently reports branch protection disabled. No protection settings were changed; changing repository governance requires an explicit owner decision.
- The Staging Worker workflow remains manual and includes remote D1 migrations and deployment. Fixing its trigger does not authorize running it.

## External and production blockers

- Production D1 schema is behind the current source migration chain. The previously verified missing production migrations/schema include Outbox DLQ partition data, Advertising event integrity/rate-limit schema, and Reel publication audit. Do not deploy current backend source to Production until a backup/restore-verified migration plan is approved and applied in the correct order.
- Media lifecycle remains unresolved. Existing Mux source and credentials do not authorize enabling uploads; the fail-closed gate and ADR-005 deferral remain in force. Advertising asset upload/preview/scanning is not complete.
- Production-capable email, SMS/OTP, and payment providers are not configured/verified. Password recovery, verified messaging flows, actual payment collection, wallet/ledger, invoices/refunds, and advanced ad spend controls remain blocked or deferred.
- Operational alert delivery, incident ownership, and verified edge rate limiting remain incomplete.

## Closure criteria

Stage 8 can be marked complete only after all of the following have evidence:

1. Six applications have independent build/typecheck and meaningful app-level test coverage; all six critical journeys have smoke/E2E coverage.
2. Backend function inventory is reconciled against approved product requirements, with each required lifecycle implemented and tested or explicitly marked blocked/deferred.
3. Architecture validation, tests, typecheck, lint, and all six builds pass on the exact current `main` commit after the owner lifts the validation hold.
4. Staging deployment and post-deploy smoke checks pass for that exact commit, without applying unreviewed schema changes.
5. Production schema/source compatibility and rollback evidence are reconciled before any separately authorized Production release.
6. Provider-dependent features remain disabled until their provider, security controls, cost, and lifecycle are explicitly approved and verified.

## Actions taken in this audit

- Fixed and verified the manual Staging Worker workflow dispatch guard and commit/artifact references.
- Did not run tests, typecheck, lint, build, CI, migrations, D1 writes, Cloudflare changes, or deployments.
- Did not enable paid services or external providers.
- Did not change branch protection or production configuration.
