# Amal critical application paths

**Baseline commit:** `b63b881576b603105d84a5c291ef3d4570265018`  
**Purpose:** Make the highest-risk user and organization journeys explicit and testable. This inventory is a test contract, not a claim that every case is already covered.

## Required test matrix

Every path must include: successful authorized operation; unauthenticated rejection; wrong-user/resource ownership rejection; wrong-role rejection; malformed and boundary input; retry/idempotency behavior where applicable; and cross-organization rejection wherever the resource is organization-owned.

| ID | Critical path | Required negative/security cases | Evidence required |
|---|---|---|---|
| CP-01 | Sign-up, email verification, sign-in, refresh and sign-out | Unverified email; invalid/expired/revoked token; suspended or pending account; role escalation | Firebase staging journey plus backend auth tests |
| CP-02 | Create customer service request | Missing/invalid fields; duplicate retry; create on behalf of another account | API contract and request ownership tests |
| CP-03 | Artisan submits quote | Non-owner artisan; closed request; duplicate submission; invalid price/state | Quote authorization and idempotency tests |
| CP-04 | Customer accepts/rejects quote | Customer other than request owner; artisan attempting customer action; stale quote | Nested-resource ownership tests |
| CP-05 | Service order state transition | Unassigned artisan; invalid transition; replayed request | State-machine and role tests |
| CP-06 | Conversation and message access | Non-participant reads, sends, hides or mutes; guessed conversation/message IDs | BOLA tests for list/detail/write |
| CP-07 | Notifications | Read/update another account's notification; stale session; silent 401 | Account scoping tests and client error-state tests |
| CP-08 | Admin and moderation actions | Non-admin; admin attempting super-admin-only action; forged client role | Backend authorization and audit assertions |
| CP-09 | Organization workspace | Non-member, inactive member, wrong organization, nested work-order/comment/invoice access, audit export | Cross-tenant negative tests and audit integrity tests |
| CP-10 | Reels, media and advertising | Unauthorized publish/delete, media ownership mismatch, forged event, duplicate event | Role/ownership, signed-media and event idempotency tests |

## Organization boundary

Organization-private data is limited to explicitly tenant-owned resources. The public marketplace remains global unless a product decision reclassifies a domain. Never infer tenant ownership from a UI route. Consult `docs/architecture/TENANT_DATA_INVENTORY.md` and the canonical classification JSON before changing schema or queries.

## Completion rule

A path is complete only when tests exist, run in CI on the candidate commit, and prove both allowed and denied behavior. A passing mocked provider test is not live identity acceptance. A passing unit test is not a substitute for staging smoke or a real user journey.
