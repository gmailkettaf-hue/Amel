# Reels Module

**Status:** Pure domain policy, additive Reels-owned D1 schema, repository primitives, and application service are implemented. HTTP routes, media pipeline, feed, UI, and MCP server/tools are not implemented.

## 1. Purpose and ownership

Reels owns short-form video content, publisher attribution, publication lifecycle, feed read model, distribution policy, reel interactions, content reports/moderation workflow integration, and Reels analytics.

Reels is an independent product/application domain. Its internal rules may evolve without requiring changes to Customer, Artisan, Advertising, Admin, or AMAL CORE, provided its published contracts remain compatible.

## 2. Owned database tables

**Current state:** `reels` is owned by Reels and introduced additively in `apps/backend/migrations/0015_reels.sql`. It stores publisher attribution, an opaque media asset reference, caption, publication state, distribution state, free/paid marker, active flag, and timestamps. Video bytes are not stored in D1. No media provider is provisioned. Reels must not write to tables owned by Accounts, Artisans, Catalog, Requests, Quotes, Messaging, Reviews, Advertising, or Admin.

## 3. Public API exports

**Current exports:** policy types/helpers and `ReelsService` are exported through the module index. Repository primitives remain implementation details; the export is temporary for internal composition and must not be treated as a database API for other modules.

The public API must expose only stable domain operations and read models, not database access.

## 4. Commands and queries

Implemented application capabilities (not yet exposed as HTTP routes):

- Create draft records using an opaque media asset reference.
- Read the owner's library through the Reels repository.
- Transition publication state with optimistic current-state matching.
- Read a single role-adaptive feed.
- Read a single public reel and publisher summaries.
- Record supported interactions and content reports.
- Manage distribution state independently from publication state through repository operations.
- Provide administration operations through explicit, audited permissions.

Current product policy: a non-subscribed artisan may have one free active Reel at a time. Draft creation does not consume the slot; activation on publication checks the configured limit atomically. This is a Reels-owned policy and must remain configurable/changeable without changes to other applications. Expiry of distribution does not delete the Reel from its owner's library.

## 5. Domain events

Candidate events to validate during implementation:

- Reels.ReelCreated
- Reels.ReelSubmitted
- Reels.ReelProcessingCompleted
- Reels.ReelPublished
- Reels.ReelRejected
- Reels.ReelDistributionEnded
- Reels.ReelRemoved

Event names and payload schemas are provisional until the event contract is implemented and reviewed. Events must not include private account data or media secrets.

## 6. Dependencies and allowed cross-module calls

- **Accounts:** authenticated canonical user identity and current account authorization; no duplicate identity/session implementation.
- **Artisans:** resolve professional publisher identity, current professional status, and public artisan information through the Artisans public contract.
- **Catalog:** resolve service/category references through its public contract.
- **Admin:** moderation decisions and audited administrative actions through explicit public contracts.
- **Advertising:** advertising placements/insertion through its public contract; Reels does not own campaign billing or campaign management.
- **Requests, Quotes, Services, Messaging, Reviews:** Reels may provide navigation/context identifiers but does not create or own these records.
- **AMAL CORE / Display:** presentation and navigation only; CORE does not own Reels business logic and Display receives presentation data only.
- **MCP:** expose narrowly scoped tools/resources for cross-application AI capability access where needed. MCP calls must enter through the owning application's service/policy boundary; no direct database access. MCP is not required for internal Reels execution.

No direct imports from another module's internal files and no SQL against another module's tables. The new migration owns only the `reels` table.

## 7. Test plan and Definition of Done

- Publisher identity, ownership, role/capability, and current-status authorization.
- Concurrent attempts to exceed the active free Reel policy; the current repository uses a conditional insert that checks the configured limit in the same D1 statement.
- Publication lifecycle and invalid transitions.
- Distribution expiry is independent from publication and owner-library retention.
- Feed visibility, filtering, ranking determinism, and read-model isolation.
- Interaction authorization, duplicate/idempotent requests, and privacy allowlists.
- Moderation audit trail and publisher/admin separation.
- Public contract and MCP authorization tests.
- Media processing, file validation, delivery, deletion, and retention tests after the media ADR is approved.
- Architecture validation confirms no foreign-table SQL or internal cross-module imports.

**Definition of Done:** Reels can be developed, tested, operated, and changed independently; its contracts are versioned and tested; failure or internal change in Reels does not require rewriting other applications; all relevant CI checks pass. No paid media provider or production resource is activated without explicit approval.