# AMAL — Stage 6: Async Mutation Lifecycle Consistency

- **Date:** 2026-12-31
- **Status:** Complete at source-review level.
- **Branch:** `main` only.
- **Execution constraint:** No tests, typechecks, lint, architecture validation, builds, E2E, CI, deployment, database, secrets, or infrastructure operations were run or changed.

## Shared contract

The existing `shared/ui/src/run-action.ts` remains the single lightweight mutation lifecycle helper. It owns busy start/end, clearing and reporting mutation errors, suppressing expected `StaleSessionRequestError`, conditional state updates through `shouldUpdate`, and asynchronous success callbacks. No new abstraction, dependency, global mutable state, or retry policy was introduced.

## Source migrations

| File | Mutations aligned |
|---|---|
| `shared/ui/src/useSupportCenter.ts` | create support case, send reply, update status |
| `apps/artisan/src/useArtisanMessaging.ts` | send message |
| `apps/customer/src/useCustomerConversations.ts` | hide/restore conversation, start conversation, send message |
| `apps/customer/src/useArtisanPublicProfile.ts` | follow/unfollow, like/unlike, add/delete comment |
| `apps/core/src/useOrganizationWorkspace.ts` | shared organization mutation orchestration and success notices |

Each migrated action preserves its existing API method, URL, request payload, and domain-specific success behavior. Existing mounted/lifecycle/generation guards are passed through `shouldUpdate`; domain state changes run in `onSuccess` after the runner confirms the action is still current.

Organization form resets were moved behind the success callback so an invalidated operation cannot clear a newer form. Support scope, active conversation, and profile generation checks remain local to their owning feature.

## Lifecycle reset hardening

- Artisan messaging reset clears the busy state after invalidating pending sends.
- Customer conversation state reset clears the shared busy state.
- Changing the viewed artisan profile resets busy/error/notice state so a previous profile action cannot leave the new profile visually busy.
- Switching organizations releases the busy state when the previous workspace operation is invalidated.

## Deliberately not migrated

These flows retain specialized handling because they are not ordinary mutations or have distinct semantics:
- Customer search, dashboard loading, Admin dashboard loading, Artisan dashboard loading, Support Center reads, and public-profile reads: query loading, pagination, partial failures, and request ordering are not mutation lifecycles.
- Google/Facebook and email/Firebase authentication: provider callbacks, multi-step verification, nonce renewal, and distinct user-facing messages remain specialized.
- Global navigation: navigation may redirect the document and is not a normal domain mutation.

This avoids forcing a mutation helper onto reads or protocol-specific authentication. Admin, Artisan and Advertising mutation hooks already using `runAction` were retained.

## Test-source alignment

Updated test module mocks to preserve the real shared `runAction` export while mocking only API/session boundaries. This includes Artisan messaging/communication, Customer conversations/profile/dashboard, Core organization workspace, and the relevant Customer, Artisan, Admin, Reels, Community and Advertising app-level test modules. Existing behavioral test cases were preserved; no test was executed.

## Exit decision

**Stage 6 is closed at source level.** The selected mutation paths now share one lifecycle contract, stale-context guards remain in place, and read/auth/navigation flows retain their correct specialized behavior.

## Verification status

No Vitest, TypeScript, ESLint, architecture validation, build, E2E, CI or deployment was run. Runtime correctness remains unverified under the owner's explicit prohibition.
