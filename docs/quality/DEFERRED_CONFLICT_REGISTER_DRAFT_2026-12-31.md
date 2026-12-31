# AMAL — Deferred Conflict Register (Discussion Draft)

**Status:** Draft for owner discussion after completion of the ten-stage code-quality task.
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

## C-04 — Reels advertising integration versus Advertising delivery policy

- **Reels module documentation:** describes consuming `GET /api/v1/advertising/inventory?surface=reels` and posting signed tracking events.
- **Advertising module documentation:** states Core is the only paid placement; `surface=reels` returns empty inventory and non-Core tracking is rejected.
- **Why it matters:** module contracts and product behavior disagree; implementation must not create an unauthorized paid placement.
- **Deferred decision:** decide whether Reels is an organic-only surface or an approved sponsored placement, then align both module contracts and frontend behavior.
- **Safe handling now:** follow the stricter Advertising policy (Core-only paid placement); do not add Reels ad delivery.

## C-05 — Independent applications versus shared identity/session dependencies

- **Product architecture direction:** independently maintainable apps with a lightweight Core entry/routing layer.
- **Current source:** apps share `@amal/ui` session/auth/navigation utilities and call the common backend; Core acts as the authentication entry point and handoff target.
- **Why it matters:** independence must not be confused with duplicating authentication or allowing every app to own divergent session rules.
- **Deferred decision:** define the minimum shared platform contract and permitted shared packages, while keeping business logic and data ownership within each app/module.
- **Safe handling now:** do not introduce a combined fourth app or duplicate auth/session implementations.

## C-06 — Community backend separation versus platform backend composition

- **Current repository:** a separate `apps/community-backend` exists alongside the primary `apps/backend`; Community frontend uses its own API client.
- **Why it matters:** ownership, deployment and shared identity boundaries need to be explicit to avoid duplicated cross-domain rules.
- **Deferred decision:** retain the separate Community backend or converge its transport into the primary backend while preserving Community data/module ownership.
- **Safe handling now:** no backend consolidation or deployment changes as part of the quality task.

## C-07 — Reels media readiness versus documented feature claims

- **Reels module documentation:** R2 private MP4 upload/playback paths exist, but no transcoding, scanning, image portfolio upload, deletion/retention automation or complete media pipeline.
- **Why it matters:** source presence must not be represented as full production readiness.
- **Deferred decision:** approve the provider-neutral media pipeline, scanning, processing, delivery and retention scope separately.
- **Safe handling now:** preserve explicit limitations; no paid provider activation or production media operations.

## C-08 — Commercial release gates versus development/test progress

- **Owner direction:** completed feature work should reach the test environment automatically, while production/commercial approval remains a separate gate.
- **Current operational constraints:** no production approval is implied by code completion; commercial approval and restore/release checks may remain distinct controls.
- **Why it matters:** development throughput must not accidentally authorize production changes, and release gates must not block safe test iteration.
- **Deferred decision:** document the exact development deployment path and independent production approval gates.
- **Safe handling now:** this task does not deploy, mutate infrastructure, secrets or remote databases.

## C-09 — Test prohibition during the current task versus quality acceptance evidence

- **Current task instruction:** do not run any tests or automated checks during these stages.
- **Quality plan:** the final quality stage ordinarily expects validation evidence.
- **Why it matters:** code review can proceed, but runtime correctness cannot honestly be claimed without execution.
- **Deferred decision:** decide when the global test hold is lifted and which validation set is authorized.
- **Safe handling now:** no Vitest, typecheck, lint, architecture validation, build, E2E or CI execution. Report source review separately from runtime verification.

## C-10 — Current documentation as authority versus source reality

- **Observed condition:** some module documents and constitutional statements diverge from current implementation or from each other.
- **Why it matters:** developers and future agents may follow contradictory contracts.
- **Deferred decision:** define a single precedence rule and a controlled process for synchronizing Constitution, ADRs, module contracts and code.
- **Safe handling now:** record factual discrepancies with file references; do not rewrite product/security policy as an incidental cleanup.

## Discussion order after the ten stages

C-01, C-02 and C-03 were resolved by Constitution v6.20 §5.2 (introduced in v6.19) and ADR-018; they are not pending discussion.

1. C-04 (Reels advertising contract).
2. C-05 and C-06 (application/backend boundaries).
3. C-07 (media readiness).
4. C-08 and C-09 (release and validation gates).
5. C-10 (documentation authority and governance).

The remaining C-04 through C-10 entries are discussion drafts only. C-01 through C-03 were resolved later through the owner's engineering criteria and the recorded ADR, not by creation of this register.
