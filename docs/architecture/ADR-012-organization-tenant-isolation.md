# ADR-012: Organization tenant isolation boundary

- Status: Proposed for staged implementation; not a production authorization to onboard private enterprise data.
- Date: 2026-12-29
- Owners: Amal platform maintainers

## Context

Amal is a shared marketplace and a growing enterprise workspace. A signed-in account may participate in more than one organization. A request must never gain access to another organization's private workspace by changing an organization identifier, guessing a record ID, reusing a cache key, or triggering an asynchronous job.

The marketplace's public discovery model and an organization's private workspace are different data domains. Adding `organization_id` indiscriminately to global accounts or public marketplace tables would change product semantics and risks breaking the existing consumer marketplace. Tenant ownership must be decided per data domain, not inferred from the route where it is displayed.

## Decision

1. `organizations` is the tenant root. Membership is resolved server-side from the authenticated Amal user and the requested organization on every protected request.
2. Organization-owned workspace records must carry `organization_id`. Reads, writes, joins, exports and mutations must constrain both the organization and the resource identifier. Cross-tenant requests return the same not-found behavior as missing records where disclosure would reveal existence.
3. Client-provided organization IDs, roles, tenant claims and headers are selectors only; they are never authorization evidence. Roles are read from active server-side memberships.
4. Shared Amal accounts remain global identities. Organization membership links an identity to a tenant; it does not copy credentials or grant platform-wide roles.
5. Public marketplace data remains globally discoverable under existing marketplace policy unless a separately approved product decision defines organization-owned marketplace inventory. It must not be silently treated as private tenant data.
6. Every new tenant-owned table uses tenant-aware uniqueness and composite foreign-key constraints where supported. Repository methods accept an explicit organization ID and include it in every query.
7. Audit events include organization ID and actor identity. The D1 hash chain is tamper-evident but not an independently immutable audit archive.
8. Tenant identifiers must be included in cache keys, search namespaces, object-storage paths, idempotency keys, event payloads and background-job inputs whenever those systems process tenant-owned data.
9. No tenant feature is enabled for production until schema backfill, negative isolation tests, operational review and rollback rehearsal are complete.

## Current implementation boundary

The enterprise foundation currently includes organization membership, organization audit events, OIDC provider metadata/flow foundations, organization work orders/comments and organization invoices/lines. These resources are tenant-scoped in their organization routes.

The following existing marketplace areas are **not yet certified as tenant-isolated**: customer and artisan profiles, service requests, quotes, conversations/messages, notifications, catalog/search, Reels and media, advertising, exports, caches, outbox consumers and scheduled maintenance. They remain under the existing shared-marketplace model until their ownership semantics are explicitly decided and each data path is migrated and tested. Do not place one enterprise customer's private data in those paths on the assumption that organization membership protects it.

## Required isolation proof before pilot

- Build a data inventory for every table, route, repository, event, queue consumer, scheduled task, cache and media path; classify each as global, tenant-owned or platform-only.
- For every tenant-owned resource, test tenant A cannot read, list, mutate, delete, export, search or reference tenant B's records, including nested relations and guessed identifiers.
- Verify suspended/removed memberships lose access immediately, including already-issued sessions and background work.
- Verify tenant scope is preserved in idempotency, audit, event delivery, retry and export flows.
- Exercise migrations on a disposable D1 database and rehearse restore/rollback before staging.
- Run realistic load tests and capture API p95/p99 and error rates without regressing the mobile bundle/performance budgets.
- Complete independent security review and qualified Algerian legal review before making compliance claims.

## Rollout sequence

1. Keep the organization workspace behind server-side membership authorization.
2. Complete the ownership inventory and decide the scope of enterprise-private marketplace data.
3. Migrate one domain at a time with additive migrations, explicit backfill checks and tenant-negative tests.
4. Deploy to staging only after CI, CodeQL and migration rehearsal pass.
5. Pilot with synthetic/non-sensitive data; review audit, observability, restore and performance evidence.
6. Production enablement requires a separate explicit release approval and verified backup.

## Consequences

This decision preserves the current public marketplace and shared account model while allowing isolated enterprise workspaces to grow safely. It deliberately prevents an unsupported claim that the entire Amal platform is already multi-tenant or enterprise-production-ready.
