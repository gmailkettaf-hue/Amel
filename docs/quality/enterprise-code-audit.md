# AMAL Enterprise Code Audit

**Baseline commit:** `3e41241c1cba3addb5e5a0321c972abe9ada9947`  
**Branch:** `ui-launcher`  
**Date:** 2027-01-01  
**Status:** Initial repository-wide inventory; detailed module-by-module review remains open.

## 1. Baseline evidence

The Git tree was enumerated recursively at the baseline commit.

| Measure | Observed |
|---|---:|
| Tree entries (files + directories) | 953 |
| Files (blobs) | 793 |
| TypeScript/TSX/JavaScript/CSS production-source candidates (excluding tests and declaration files) | 369 |
| Production-source files over 16 KiB | 0 |
| Production-source files over 32 KiB | 0 |
| Exact duplicate-content groups | 30 |
| Files participating in those duplicate groups | 89 |
| Exact same-content files shared between `apps/core` and `apps/amal` | 15 |

These are reproducible inventory measurements, not a code-quality score. File size alone does not establish readability or correctness.

## 2. Findings requiring engineering action

### F-01 — Legacy Core and unified AMAL overlap
**Evidence:** `apps/core/package.json` and `apps/amal/package.json` define near-identical Vite/React build workspaces. The recursive Git tree shows 15 byte-identical files between the two trees, including the HTML entry, InstallButton, Organization workspace files, sponsored inventory hook, routing config, and styles. The unified shell entry is `apps/amal/src/main.tsx`; `apps/amal/src/workspace-loader.tsx` imports feature workspaces directly.

**Risk:** Two Core-like workspaces can drift, duplicate tests and build work, and confuse new contributors or agents about the canonical shell.

**Required closure:** Trace package scripts, imports, CI jobs, bundle budgets, Pages projects, redirect targets, rollback paths, and all references to `@amal/core`. Decide whether `apps/core` is an intentional legacy/compatibility package or retired. Only then consolidate or remove files.

**Priority:** P0 architecture clarity; no blind deletion.

### F-02 — Repeated legacy Pages plumbing and static assets
**Evidence:** Exact duplicate groups include seven copies of `functions/api/[[path]].ts`, repeated `public/_redirects`, repeated `public/icons/amal.svg`, and repeated headers/configuration across legacy workspace directories.

**Risk:** Security headers, proxy behavior, redirects, and branding can diverge when one copy changes and others do not.

**Required closure:** Map each copy to an active Pages project and its current deployment status. Prefer a single canonical template or shared generation step only if Cloudflare Pages packaging and rollback remain reliable. Keep retired-origin redirects where they are still required.

**Priority:** P1 after F-01 dependency tracing.

### F-03 — Repeated workspace build configuration
**Evidence:** Multiple app package manifests repeat the same React, Vite, TypeScript, Testing Library, jsdom, Tailwind, and PostCSS versions. Some app packages have different test scripts and dependency sets.

**Risk:** Version drift and unnecessary maintenance overhead.

**Required closure:** Identify truly common dev dependencies and workspace-level config. Hoist only dependencies proven to be used consistently; keep feature-specific dependencies local. Validate lockfile reproducibility and every workspace build.

**Priority:** P1.

### F-04 — Large documentation surface and context ambiguity
**Evidence:** `CONSTITUTION.md` is approximately 79 KiB; the implementation roadmap is a long chronological log. Multiple readiness, audit, and engineering documents exist.

**Risk:** Agents may read conflicting or stale documents, repeat decisions, or spend context on history instead of current contracts.

**Required closure:** Keep the Constitution authoritative, make `AGENTS.md` the concise entry point, and create a small architecture index linking only current contracts. Preserve historical evidence; do not delete history to make documents shorter. Label superseded decisions clearly.

**Priority:** P1.

### F-05 — CSS ownership and legacy style duplication
**Evidence:** UI architecture documentation specifies one shared design-system entry and lazy workspace-scoped styles. The unified loader imports feature styles from legacy workspace folders; duplicate files also exist across legacy app trees.

**Risk:** Accidental global leakage, order-dependent overrides, duplicated palette rules, and visual regression across workspaces.

**Required closure:** Trace actual runtime imports and generated CSS chunks. Consolidate only after confirming scoping, import order, lazy loading, RTL, reduced-transparency behavior, and mobile visual snapshots.

**Priority:** P1.

## 3. Existing quality controls observed

- Root scripts include typecheck, ESLint, Vitest, architecture validation, workspace builds, and Playwright E2E.
- CI runs dependency audit at high severity, TypeScript, lint, migration validation, unit/integration tests, E2E, all workspace builds, unified chunk verification, bundle budgets, and PWA verification.
- Architecture validators enforce module boundaries, source-file size budgets, workspace entry-point budgets, unified SPA constraints, and selected UX invariants.
- The preview workflow for the baseline commit completed successfully. Its run is recorded at https://github.com/gmailkettaf-hue/Amel/actions/runs/53128460482.

These controls are valuable but do not replace manual review of every security-sensitive path or prove operational readiness.

## 4. Prioritized audit execution

| Priority | Workstream | Exit evidence |
|---|---|---|
| P0 | Resolve canonical shell and legacy Core ownership | Complete dependency map; one documented source of truth; no broken rollback/deploy path |
| P0 | Backend module and authorization review | Public API boundary checks; ownership/tenant tests; sensitive mutation/idempotency tests |
| P0 | Authentication/session review | Threat-oriented tests for token refresh, logout, provider callbacks, role changes, and origin handling |
| P1 | CSS/UI ownership and duplicate Pages plumbing | Runtime import map; visual regression; no unintended global styles |
| P1 | Dependency and workspace config rationalization | Frozen lockfile; all workspaces build/test; no unused dependency removals without proof |
| P1 | API contracts and error handling | Schema/route consistency and integration coverage |
| P1 | Documentation and AI onboarding | One authoritative index; ADR links; reproducible setup and test instructions |
| P2 | Performance and bundle optimization | Before/after gzip and runtime measurements |
| P2 | Operations and recoverability | Documented staging/prod separation, backup/restore drill evidence, observability and incident runbooks |

## 5. Review checklist for every module

- Read every production source file and its tests in full.
- Map inbound callers, exports, cross-module imports, environment bindings, API routes, DB tables, and workflow references.
- Check correctness, error paths, input validation, authorization, ownership, idempotency, concurrency, and logging.
- Identify duplicate logic, unused exports, dead files, oversized responsibilities, and avoidable dependencies.
- Check accessibility, RTL, responsive behavior, reduced motion/transparency, and CSS leakage for UI modules.
- Add regression tests before behavior changes or deletion.
- Record evidence, decisions, and residual risks in the roadmap.

## 6. Non-negotiable guardrails

- No merge to `main`, branch protection changes, or Production deployment as part of this audit.
- No destructive D1 operations or migration-history rewrites.
- No deleting exact duplicates until all consumers and deployment/rollback paths are traced.
- No new framework, service, dependency, or abstraction without a measured need.
- A successful CI run is evidence for that commit and those checks only; it is not a 10/10 enterprise certification.

## 7. Completion status

**Initial inventory:** complete.  
**Agent instructions:** established in `AGENTS.md`.  
**Detailed line-by-line review:** open.  
**Findings F-01 to F-05:** recorded; closure work not yet complete.  
**Enterprise readiness:** not certified.
