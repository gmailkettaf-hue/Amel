# AMAL — Stage 6: Async Operation Lifecycle Consolidation

- **Date:** 2026-12-31
- **Status:** Source changes completed; execution verification intentionally deferred.
- **Branch:** `main` only.
- **No tests, typechecks, lint, architecture checks, builds, E2E, CI, deployment, DB, secrets, or infrastructure operations were run.**

## Objective

Use the existing `shared/ui/src/run-action.ts` as the single lifecycle helper for mutation flows where busy/error handling, stale-screen protection and post-success updates were duplicated. Preserve specialized loading/query behavior and authentication-provider flows rather than forcing unrelated operations through a mutation abstraction.

## Changes

| Area | Change |
|---|---|
| Shared Support Center | Routed create case, reply, and status changes through `runAction`; retained case/scope identity guards and refresh sequencing. |
| Artisan messaging | Routed message sends through `runAction`; retained duplicate-send prevention, draft-version checks, active conversation checks, and pending-send cleanup. |
| Core organization workspace | Routed organization creation, member/work-order/invoice mutations through `runAction`; moved form clearing behind the current-generation success callback so stale operations cannot clear a newer form. |
| Customer public artisan profile | Routed follow/unfollow, portfolio like, comment create/delete through `runAction`; retained lifecycle-generation protection and post-mutation comment reload. |
| Customer conversations | Routed hide/restore, start conversation, and message send through `runAction`; retained pending-send keys, session-generation guards and private-state invalidation. |

Tests were updated to preserve the real shared runner in the affected hook test modules while mocking only the API/session dependencies. These tests were edited, not executed.

## Scope deliberately left specialized

- Search and dashboard loaders remain query flows, not mutations.
- Google/Facebook/Firebase login remains in the authentication-specific flow; it has nonce refresh, provider callbacks and redirect/session semantics that do not fit a generic mutation wrapper.
- Admin mutation hooks, artisan mutation hooks and advertising campaign actions were already using `runAction`.
- Partial-data loaders keep their explicit per-resource error policy.
- No API route, payload, permission, business rule, UI design or dependency was changed.

## Lifecycle correctness considerations

- A stale/unmounted/context-switched operation must not update the current screen.
- User-entered drafts are cleared only after the matching mutation succeeds and the same lifecycle remains active.
- Duplicate message sends remain blocked per active conversation and lifecycle.
- Context-switch cleanup resets busy state so an invalidated operation cannot leave the new screen stuck in a loading state.
- Existing shared runner suppresses stale-session errors and avoids logging credential or request-body data.

## Exit decision

**Stage 6 is closed at source level.** The selected duplicated mutation lifecycles now use the common runner; query, authentication and partial-loading workflows remain specialized because forcing them into the mutation helper would increase complexity and weaken their distinct error semantics.

This is not a runtime verification claim. All automated validation remains blocked by the explicit no-test/no-check/no-CI instruction.
