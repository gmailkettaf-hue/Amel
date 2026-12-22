# AMAL — Decision Log

This is the durable record of approved decisions and material changes. It complements (does not replace) `CONSTITUTION.md` and accepted ADRs.

## Approved product decisions

| ID | Decision | Authority / evidence | Status |
|---|---|---|---|
| D-001 | Customer experience is Instagram-inspired; artisan experience is Facebook-inspired. Amal keeps its own brand/assets. | `CONSTITUTION.md` v6.4; PR #12 | Approved |
| D-002 | Customer + artisan experiences belong to one role-adaptive user application/account; admin remains a separate protected app. | `CONSTITUTION.md` v6.4; PR #12 | Approved product direction; implementation unverified |
| D-003 | Reels, commercial advertising and recruitment are core final-product scope. Commercial ads and job listings remain separate domains. | `CONSTITUTION.md` v6.4; safe repair blueprint | Approved scope; implementation unverified |
| D-004 | Do not use production D1 for tests or restore rehearsals; use local/disposable/isolated targets. | Safe repair blueprint | Safety invariant |
| D-005 | Do not touch unrelated Worker `amel`; application Worker names are `amal-backend` and `amal-backend-staging`. | Safe repair blueprint and environment inventory | Safety invariant; verify names before deployment |
| D-006 | Keep OTP registration fail-closed in production until a real Algeria-capable provider, rate controls and delivery evidence are implemented. | ADR-002 and safe repair blueprint | Release gate |
| D-007 | Preserve the Cron-inline outbox model unless measured evidence and a superseding ADR justify a change. | ADR-003 and safe repair blueprint | Current architecture decision |
| D-008 | Do not implement media uploads/R2 ad hoc; first approve a media architecture ADR covering upload, scanning, transcoding, moderation, delivery, deletion and retention. | ADR-005 and safe repair blueprint | Required prerequisite |

## Change-control rules

- New decisions must include an ID, date, exact decision, reason, alternatives considered, affected files/modules/data, migration/compatibility impact, rollback, and explicit approval source.
- A conversation suggestion is not an approved decision until the user explicitly accepts it or it is already present in the constitution/accepted ADR.
- If a new request conflicts with an approved decision, do not silently rewrite the decision. Record the conflict and ask one focused question only if intent cannot be resolved from the user's explicit instruction.
- Superseded decisions remain in this file with a superseded status and a link to the replacement; never erase decision history.
