# AMAL — Agent Engineering Contract

This file is the entry point for every human or AI contributor. Read it before changing code.

## Authority and decisions
1. Read `CONSTITUTION.md` first. It is the product and architecture source of truth.
2. Read the relevant ADRs in `docs/decisions/`, the owning module's public `index.ts`, API conventions, and the current implementation roadmap before changing a module.
3. If documents conflict, do not silently invent a third rule. Record the conflict, follow the Constitution, and update the lower-level document in the same change when safe.
4. Keep `docs/amal-implementation-roadmap.md` current for every meaningful engineering batch.

## Architecture
- Preserve the Modular Monolith, DDD, vertical slices, and one unified SPA. Do not introduce microservices, micro-frontends, runtime federation, iframes, a central business-logic layer, or new infrastructure without a documented, measurable need.
- Core owns the application shell, navigation, session presentation, and workspace composition only. Business rules and data ownership remain in the owning feature/backend module.
- Each workspace owns its screens, state, styles, tests, and business-facing behavior. Cross-module backend imports must use the target module's public API.
- `shared/*` contains genuinely cross-cutting primitives and contracts. Do not move feature-specific business logic into shared packages.
- Prefer explicit, small functions and types over generic frameworks, service locators, speculative abstractions, or duplicate implementations.
- Preserve RTL, accessibility, reduced-motion/transparency support, mobile safe areas, and the approved mint/green-glass visual identity.

## Change procedure
1. Establish the current branch, HEAD SHA, working-tree/remote state, and relevant CI status. Never overwrite a newer ref; use expected-SHA updates.
2. Trace callers, imports, public exports, API contracts, data ownership, migrations, workflows, and runtime consumers before moving or deleting code.
3. Read the complete target file and the tests around it. For risky changes, inspect the full call path, not only a search excerpt.
4. Make the smallest coherent change. Do not mix unrelated refactors, formatting churn, UI redesign, and behavior changes in one patch.
5. Add or update tests for changed behavior and architectural boundaries. Never weaken, delete, skip, or rewrite a failing test merely to make CI green.
6. Update the roadmap and relevant docs in the same batch.
7. Run the narrow tests first, then typecheck, lint, architecture validation, unit/integration tests, E2E, build, bundle budgets, and PWA checks as applicable.
8. Inspect the final diff and verify the branch head after writes. Report exact commands/results and any remaining blockers.

## Deletion and deduplication
- Identical hashes are candidates for investigation, not proof that files are redundant.
- Before deleting a duplicate, identify every import, package script, workflow, Pages project, redirect, test, and rollback path that consumes it.
- Do not delete generated files, migration history, public assets, or legacy deployment files until their ownership and retirement path are documented.
- Do not consolidate workspace CSS unless loading order, scoping, lazy-loading, and visual regression tests remain correct.
- Do not add dependencies for tasks achievable with the current toolchain.

## Security and data
- Backend authorization is authoritative; UI visibility is not security.
- Preserve tenant/user ownership checks, validation, idempotency, audit events, and safe error handling.
- Never commit secrets, tokens, personal data, or real credentials. Public client keys are not secrets, but must remain correctly scoped.
- Treat migrations as append-only and additive unless an explicitly approved migration plan proves otherwise.
- Never run destructive database operations or production changes as part of code cleanup.

## Release and branch safety
- Work on the currently authorized feature branch; do not create branches unless explicitly asked.
- Do not merge to `main`, enable branch protection, or deploy Production without explicit authorization.
- Staging/preview validation is allowed only through the repository's existing safe workflow and must be verified against the exact commit SHA.
- Do not claim a deployment, test, security review, backup restore, or enterprise readiness without direct evidence.

## Definition of done
A change is done only when:
- its behavior and ownership are clear;
- affected tests pass and relevant contracts remain intact;
- architecture, lint, types, and builds pass where applicable;
- no unrelated diff or unexplained duplication was introduced;
- docs and roadmap match the implementation;
- the exact commit and verification evidence are recorded.

Enterprise quality means understandable, testable, secure, operable, and maintainable code—not more layers or more files.
