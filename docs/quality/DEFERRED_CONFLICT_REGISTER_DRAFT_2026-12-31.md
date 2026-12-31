# AMAL — Deferred Conflict Register (Discussion Draft)

**Status:** Owner decisions recorded on 2026-12-31; implementation alignment and verification remain separate work.
**Created:** 2026-12-31
**Handling rule:** Do not stop current implementation work to debate these items. Do not silently resolve constitutional/product/security decisions while executing technical stages. Carry the relevant decision gates into the implementation plan and isolate changes that depend on them.

This file is a discussion register, not an approval, architecture decision, or authorization to change production behavior.

## C-01 — Refresh-token transport: RESOLVED

- **Decision:** HttpOnly first-party Cookie is the browser contract; Access Token remains in memory. Refresh Token is never exposed in JSON or stored in browser storage.
- **Authority:** Constitution v6.20 §5.2 (introduced in v6.19) and ADR-018.
- **Implementation:** cookie-only schema and route contract committed on `main`; JSON body fallback removed.
- **Reason:** one transport is smaller and easier to maintain, avoids persistent JavaScript-readable secrets, and matches the existing session implementation.
- **Status:** resolved at source/document level; no runtime checks were run.

## C-02 — Cookie SameSite policy and API origin topology: RESOLVED

- **Source evidence:** all seven Pages apps have `functions/api/[[path]].ts` same-origin proxies forwarding `/api/*` to the appropriate staging or production Worker. The proxy preserves request headers and forwards the Worker response headers, including Set-Cookie.
- **Decision:** retain `SameSite=Lax; Secure` in staging/production and host-only cookie scope. Browser requests remain same-origin to Pages; the Pages Function performs the Worker hop server-side.
- **Authority:** Constitution v6.20 §5.2 (introduced in v6.19) and ADR-018.
- **Status:** resolved at source/configuration level; no Pages deployment or browser verification was performed.

## C-03 — Legacy refresh-token body fallback: RESOLVED

- **Decision:** remove JSON body fallback from refresh/logout. The repository contains web/PWA clients only; source search found no production caller supplying a body token. The only body-based callers were route tests, now rewritten to use cookies.
- **Implementation:** shared schemas reject the legacy `refreshToken` field; routes require an allowed Origin and read the HttpOnly cookie only.
- **Future native clients:** require a separate ADR and explicit contract; do not restore a dual-mode endpoint by default.
- **Authority:** Constitution v6.20 §5.2 (introduced in v6.19) and ADR-018.
- **Status:** source changes committed; tests were updated but not run.

## C-04 — Reels advertising integration versus Advertising delivery policy: DECIDED

- **Owner decision:** Option B — Reels supports organic content and paid sponsored placements.
- **Required alignment:** reconcile Reels and Advertising API contracts, inventory eligibility, signed impression/click tracking, frontend placement behavior, moderation, and reporting so Reels ads are explicitly supported end-to-end.
- **Boundary:** this decision approves the product behavior; it does not itself implement or deploy ad delivery, change pricing, or authorize production operations.
- **Status:** decision recorded; implementation alignment remains open.

## C-05 — Independent applications versus shared identity/session dependencies: DECIDED

- **Owner decision:** Option A — one shared identity/account and session contract, with only the minimum necessary shared authentication/session utilities.
- **Boundary:** each app remains independently maintainable and owns its business logic and data; shared packages must not become a home for app-specific business logic.
- **Status:** decision recorded; implementation alignment remains open.

## C-06 — Community backend separation versus platform backend composition: DECIDED

- **Owner decision:** Option B — compose Community as an independently owned module inside the primary backend.
- **Required boundary:** preserve Community's data/table ownership, domain logic, and explicit module contracts; do not allow cross-module access to private internals.
- **Boundary:** this is an architecture decision, not authorization for deployment, remote database mutation, or a broad rewrite. Consolidation must be scoped and reviewed as a separate implementation batch.
- **Status:** decision recorded; implementation alignment remains open.

## C-07 — Reels media readiness versus documented feature claims: DECIDED

- **Owner decision:** Option A — target a complete provider-neutral media lifecycle: upload, validation/scanning, processing, playback delivery, deletion, and retention.
- **Constraints:** keep provider integration replaceable; do not activate a paid provider or claim production readiness until the complete path is implemented and verified. Preserve current capability limitations in documentation.
- **Status:** scope decision recorded; implementation planning and delivery remain open.

## C-08 — Commercial release gates versus development/test progress: DECIDED

- **Owner decision:** Option A — completed development work may flow automatically to Staging; Production remains behind a separate, explicit owner approval.
- **Clarification:** the owner rejected automatic Production deployment without approval. No Production deployment or operational change is authorized by this decision.
- **Status:** decision recorded; pipeline documentation/configuration alignment remains open.

## C-09 — Test prohibition during the current task versus quality acceptance evidence: DECIDED

- **Owner decision:** Option A — authorize the complete validation set: Vitest, TypeScript, ESLint, architecture validation, Build, and available E2E tests.
- **Boundary:** this authorizes validation only; it does not authorize Production deployment. CI/Actions execution remains subject to the repository's operational restrictions and available execution mechanism.
- **Status:** test hold lifted for the approved validation set; execution and results are still pending.

## C-10 — Current documentation as authority versus source reality: DECIDED

- **Owner decision:** Option A — establish the following authority order:
  1. Constitution: product and architecture policy.
  2. Implementation roadmap: current execution state, known issues, and remaining work.
  3. ADRs: approved detailed technical decisions, subordinate to the Constitution.
  4. Module documents: module-level contracts and implementation details, consistent with higher authorities.
  5. Code: implementation to be reviewed and corrected against approved decisions; existing code does not silently create policy.
- **Conflict process:** identify the exact conflicting statements and evidence, record the required decision if policy is unclear, then update the subordinate documents and code in a scoped batch. Do not silently rewrite higher-level policy to match accidental implementation.
- **Status:** decision recorded; governance alignment remains open.

## Discussion order after the ten stages

C-01, C-02 and C-03 were resolved by Constitution v6.20 §5.2 (introduced in v6.19) and ADR-018; they are not pending discussion.

1. C-04 (Reels advertising contract).
2. C-05 and C-06 (application/backend boundaries).
3. C-07 (media readiness).
4. C-08 and C-09 (release and validation gates).
5. C-10 (documentation authority and governance).

Owner discussion is complete for C-04 through C-10. The decisions above are approved product/architecture direction, but do not imply that dependent code, documentation, CI configuration, deployments, or media/ad pipelines have already been implemented or verified. C-01 through C-03 were resolved through Constitution v6.20 §5.2 and ADR-018.
