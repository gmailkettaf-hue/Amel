# AMAL Reels — Implementation Plan

**Constitution:** 6.6
**Branch:** feat/reels-foundation-v6.6
**Status:** Phase 0 baseline documented; first pure domain-policy slice implemented. Test execution remains unverified.

## Guardrails

- Reuse existing Accounts, Artisans, Catalog, Admin, shared auth, errors, logging, and event infrastructure through public contracts.
- Do not duplicate account identity, artisan profile, service catalog, requests, quotes, messaging, reviews, or advertising campaign logic.
- Do not create microservices, extra Workers, databases, queues, or paid resources merely to make Reels appear independent.
- Keep Reels domain logic independent from AMAL CORE and Display.
- Keep publication lifecycle separate from distribution lifecycle.
- Use MCP for bounded cross-application AI capability access; never expose direct database tools.
- Preserve backward compatibility and additive migrations. No production changes in this workstream.

## Delivery phases

1. **Baseline audit:** inspect existing code, auth contracts, publisher identity, admin moderation, migrations, media/storage capabilities, frontend workspaces, test conventions, and CI.
2. **Domain boundary:** finalize module.md, public API, ownership map, publisher identity contract, and dependencies.
3. **Authorization and ownership:** define current-user/current-professional-status checks, owner resolution, and admin publishing/moderation attribution.
4. **Content lifecycle:** implement and test draft, processing, pending review, published, rejected, and removed states. Keep distribution state separate.
5. **Media architecture:** approve an ADR for upload, file validation/scanning, processing, thumbnails, storage, delivery, deletion, retention, limits, and cost before paid activation.
6. **Publishing policy:** implement configurable publishing limits, initially one free active Reel for a non-subscribed artisan; avoid hard-coding this policy into other apps.
7. **Feed and distribution:** implement one role-adaptive feed, an initial measurable ranking strategy, diversity/eligibility rules, and an isolated read model.
8. **Interactions and moderation:** add the approved interactions, reports, review, admin actions, and audit trail.
9. **Application integration:** expose only stable contracts; add MCP tools/resources for narrowly scoped cross-app capability calls; connect deep links to services and artisan profiles without moving ownership.
10. **Independent UI:** implement Reels as its own application experience; preserve a consistent watch experience while enforcing role-specific publish/manage/moderate capabilities.
11. **Verification:** unit, integration, concurrency, privacy, contract, MCP, E2E, architecture, typecheck, lint, and build checks.
12. **Controlled rollout:** staging first after the relevant safety gates; monitor and retain rollback. Production and paid resources require explicit authorization.

## Phase 0 findings

- Backend currently registers Accounts, Catalog, Customers, Artisans, Requests, Quotes, Services, Reviews, Messaging, Notifications, and Admin.
- The inspected branch contains migrations 0001 through 0014; none is a Reels migration.
- apps/backend/src/index.ts does not register Reels routes or maintenance.
- scripts/table-ownership.json has no Reels-owned table entries.
- Existing public contracts include Accounts identity lookup, Artisans profile/offerings lookup, and Catalog category/search functions.
- Media upload/processing/storage is not implemented as a Reels subsystem in the inspected code. The constitution requires a separate media ADR before paid activation.
- Current frontends in the inspected repository are apps/customer, apps/artisan, and apps/admin; Core, Display, Reels, and Advertising application workspaces are not present in that tree. Their introduction must be incremental and must not be represented as already implemented.

## Current acceptance gate

Phase 0 is accepted only when the repository baseline is documented and the first implementation can reuse existing public contracts without crossing ownership boundaries. No production deployment or paid resource is part of this phase.

## Phase 1 progress — pure domain policy

- Added apps/backend/src/modules/reels/services/reels-policy.service.ts.
- Added apps/backend/src/modules/reels/__tests__/reels-policy.test.ts.
- Implemented configurable free-active-Reel policy with default limit 1.
- Implemented publication transition validation and separate distribution eligibility.
- Encoded the rule that distribution expiry does not remove a non-deleted Reel from its owner's library.
- No DB schema, migration, upload/storage integration, routes, feed, UI, or MCP server/tools were added.
- Test execution is pending CI for the current branch head.
