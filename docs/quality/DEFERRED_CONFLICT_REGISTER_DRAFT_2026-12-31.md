# AMAL — Deferred Conflict Register (Discussion Draft)

**Status:** Draft for owner discussion after completion of the ten-stage code-quality task.
**Created:** 2026-12-31
**Handling rule:** Do not stop current implementation work to debate these items. Do not silently resolve constitutional/product/security decisions while executing technical stages. Carry the relevant decision gates into the implementation plan and isolate changes that depend on them.

This file is a discussion register, not an approval, architecture decision, or authorization to change production behavior.

## C-01 — Refresh-token transport: Constitution versus implementation

- **Constitution:** `CONSTITUTION.md` §5.2 states no Cookies in MVP and describes Refresh Token persistence in localStorage.
- **Current implementation:** `apps/backend/src/modules/accounts/refresh-cookie.ts` issues an HttpOnly `amal_refresh` cookie; `shared/ui/src/session.ts` uses credentialed requests and removes the legacy localStorage key.
- **Why it matters:** security guarantees, browser compatibility, migration and rollback must follow one authoritative contract.
- **Deferred decision:** approve HttpOnly-cookie transport and amend §5.2/ADR, or explicitly require another transport.
- **Safe handling now:** no authentication transport changes until owner approval. Preserve current source behavior; do not reintroduce localStorage persistence.

## C-02 — Cookie SameSite policy and actual API origin topology

- **Current source:** cookie uses SameSite=Lax and Secure in staging/production.
- **Unknown requiring a deployment map:** browser-visible API origin for each app and environment, including whether each request is same-origin, same-site cross-origin, or cross-site.
- **Why it matters:** cross-site fetch cookie delivery can fail under Lax; choosing None requires Secure and robust CSRF defenses.
- **Deferred decision:** select the stable first-party API hostname/topology and final SameSite policy after mapping actual origins.
- **Safe handling now:** do not weaken CORS or CSRF controls and do not change routes, DNS or Worker configuration.

## C-03 — Legacy refresh-token body fallback versus cookie-only browser contract

- **Current source:** refresh/logout read the cookie but fall back to a refresh token supplied in the JSON body.
- **Why it matters:** maintaining two transports increases exposure and makes the contract ambiguous.
- **Deferred decision:** define a bounded compatibility period and retirement date for the body fallback.
- **Safe handling now:** do not remove the fallback in this task until the owner-approved migration contract is recorded.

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

1. C-01 and C-02 (authentication transport and origin topology).
2. C-03 (legacy refresh compatibility).
3. C-04 (Reels advertising contract).
4. C-05 and C-06 (application/backend boundaries).
5. C-07 (media readiness).
6. C-08 and C-09 (release and validation gates).
7. C-10 (documentation authority and governance).

**No decision in this draft is approved by its creation.**
