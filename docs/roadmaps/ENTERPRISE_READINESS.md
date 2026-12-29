# Amal UX and Enterprise Readiness Roadmap

- **Status:** Planned roadmap; this document does not claim enterprise compliance or production readiness.
- **Product baseline:** Amal Core is the single user-facing SPA; domain screens remain independently maintained and lazy-loaded; existing Workers and D1 databases keep their current boundaries.
- **Initial market:** Local services and crafts in Sétif, Algeria.

## 1. Immediate release gate — unified experience and reliability

Ship these before expanding the enterprise surface:

- Preserve direct links, including `/customer/artisans/:artisanId`, browser back/forward, and same-origin navigation without full-page reloads.
- Keep role-restricted destinations visible as disabled links with an explicit reason; never treat frontend visibility as authorization.
- Keep lazy-loaded workspace failures isolated from the Core shell, with an accessible retry path.
- Distinguish offline/network failures, expired sessions, permission denials, and server errors. Keep form values after failures.
- Save customer service-request drafts locally per account; clear a draft only after successful submission.
- Keep Arabic RTL as the default, use logical CSS properties, preserve visible keyboard focus, accessible labels, and reduced-motion behavior.
- Add Playwright coverage for deep links, role gates, navigation history, mobile layouts, and draft restoration.
- Complete the Reels-to-artisan flow: open the publisher profile from a Reel, carry the Reel reference into the service-request journey, and restore the previous Reel position when returning.
- Audit dialogs and menus for focus entry/return, Escape handling, keyboard operation, and correct ARIA state.
- Keep Community Firebase-free and retain its independent Worker/D1 boundary.
- Keep release workflows explicit, preflighted, backed up, and verifiable. Do not deploy production from this PR.

## 2. Enterprise identity and governance — gated by a real enterprise pilot

### Multi-tenancy

Before accepting multiple organizations with private data, perform a complete data-model and query audit. The current presence of application roles is **not evidence of tenant isolation**.

If multi-tenant access is required:

1. Define one canonical `tenant_id` and organization membership model.
2. Inventory every tenant-owned table, join, background job, export, cache key, and object-storage path.
3. Add tenant-scoped repository/service APIs and enforce tenant context server-side on every read and write.
4. Add cross-tenant negative tests for list, detail, search, attachments, exports, notifications, and background jobs.
5. Migrate existing single-market data through a reviewed, reversible migration.

Do not add nullable tenant columns everywhere without a migration and authorization design.

### Enterprise identity and authorization

- Start with OIDC for the first enterprise identity provider integration.
- Add SAML 2.0 only when a customer requires it; add SCIM provisioning/deprovisioning after identity lifecycle requirements are documented.
- Extend RBAC with narrowly defined ABAC policies for sensitive operations such as quote approvals above an organization's configured threshold.
- Keep authorization decisions in the backend; client-side roles are presentation hints only.

### Auditability

Create an append-only audit event model for privileged and commercially sensitive actions: role changes, membership changes, exports, quote decisions, contract state, billing settings, and administrative overrides. Record actor, tenant, action, target, timestamp, request/trace ID, and a redacted before/after diff.

A D1 table alone is not tamper-proof. If tamper evidence is required, add hash chaining and periodic export to separately controlled storage, then test access separation and retention.

## 3. API and integration readiness

- Publish versioned OpenAPI specifications for public and partner-facing APIs.
- Use JSON Schema for event and webhook payload validation.
- Sign outbound webhooks with HMAC, include timestamps and replay protection, and provide bounded retries plus delivery logs.
- Require idempotency keys for retryable state-changing operations and test duplicate delivery.
- Introduce scoped API credentials only with expiry, rotation, revocation, audit, and least-privilege scopes.
- Provide CSV and JSON import/export first. Consider Parquet only for demonstrated analytics or bulk-data needs.
- Document API deprecation windows and migration guides before introducing breaking changes.

## 4. Security, privacy, and data residency

- Keep Dependabot update configuration and CodeQL analysis in CI. Confirm repository-level Dependabot alerts, secret scanning, and push protection in GitHub settings; workflow files alone do not enable every repository security feature.
- Pin third-party Actions to reviewed immutable commit SHAs before adopting a stricter supply-chain policy.
- Verify TLS, provider-managed encryption at rest, secret rotation, backup encryption, and key access boundaries. Do not claim KMS or customer-managed keys until implemented and tested.
- Define data inventory, purpose, retention, deletion, export, and incident-response procedures.
- Document actual D1 jurisdiction and media-storage location. Offer regional residency only when every data path supports it.
- Obtain legal review before claiming GDPR or local-law compliance.

## 5. Reliability and operations

- Add a correlation/request ID at the edge and propagate it through Workers and D1 operations.
- Start with structured logs and latency/error metrics for critical routes; add OpenTelemetry where it provides actionable traces without disproportionate cost.
- Define internal SLOs from observed traffic before publishing SLAs or a status page.
- Use health checks, deployment verification, backup/restore drills, and documented rollback steps as release gates.
- Add canary rollout only when traffic splitting and automatic rollback are supported and tested.
- Apply per-tenant quotas after multi-tenancy exists; prevent one organization's workload from exhausting shared limits.

## 6. Enterprise product surface

Build only after a pilot validates the workflow:

- Company workspace with verified organization membership and teams.
- Projects/work orders, shared quote requests, approval thresholds, and an auditable approval trail.
- Consolidated invoices and exports; integrate ERP/accounting systems only for named customer requirements.
- Trust features for verified business documents, artisan credentials, completion evidence, and shareable performance reports.
- A sandbox populated exclusively with synthetic data and clearly separated from production.
- Escrow or milestone payments require separate legal, financial, and operational review; they are not implied by the current artisan subscription billing.

## 7. Recommended first enterprise segment

Prioritize **facility maintenance, property management, and local service contractors in Sétif**. Their recurring work orders, multi-person coordination, quote approvals, and service history provide a concrete test of organization workspaces without turning Amal into a generic ERP.

Validate the pilot with a small number of organizations before building SAML, SCIM, Parquet exports, a public SLA, or expensive observability infrastructure.

## Non-negotiable constraints

- No paid Cloudflare resources, paid third-party services, or new recurring costs without explicit approval.
- No weakening of current role checks or backend authorization.
- No merging of independent Workers/D1 databases merely to simplify the frontend.
- No enterprise compliance claims without evidence, operational controls, and legal review.
- Keep mobile performance and low-bandwidth behavior as release criteria.

## Implementation status — 2026-12-29

The enterprise foundation is merged to main and the initial UI is merged to Core. The backend and UI PRs passed CI, CodeQL and Playwright verification:
- Organization and membership tables with organization-scoped membership roles.
- Lazy-loaded Amal Core organization workspace UI for organization creation, member administration, work orders and invoice lifecycle.
- Server-side membership guards, organization context, member administration and ownership transfer.
- Tenant-scoped organization work orders/comments and invoices/lines.
- Hash-linked organization audit events, append-only database triggers and chain verification.
- OIDC Authorization Code + PKCE flow code with state/nonce, issuer/audience/signature/JWKS and expiry validation; providers remain disabled by default and require explicit secrets/configuration.
- Explicit table-level tenancy classification and a CI architecture guard requiring every database table to be classified.
- ADR-012 defines the tenant boundary and staged proof required before enterprise-private data can be onboarded.

**This is not complete multi-tenancy or production-ready enterprise identity.** Existing marketplace domain tables and their routes/jobs/notifications/search/idempotency keys/media paths remain classified as not tenant-isolated. No private enterprise data may be placed in those paths until each domain is migrated and every route/background job/export/cache/object path has negative isolation tests. The combined backend and Core UI candidates passed CI/CodeQL, unit/integration, Playwright E2E, workspace builds and PWA checks before merge. No live enterprise-provider integration test has been performed. SAML and SCIM are not implemented. Audit hash chaining is tamper-evident within D1 but does not replace periodic export to separately controlled immutable storage.

The commercial and enterprise release gates remain **BLOCKED**. Do not deploy these migrations to staging/production or claim enterprise readiness until CI, migration rehearsal, complete data-path isolation, OIDC integration verification, independent audit export, operational review, security testing and legal review are complete.


## Staging verification — 2026-12-29

The backend enterprise foundation and lazy-loaded Core organization workspace are merged. Staging D1 migrations 0041–0046 were applied and verified; the staging deployment workflow backed up both independent D1 databases, deployed both staging Workers, and passed health/auth smoke checks. The Core organization workspace preview is deployed at https://staging-deploy.amal-core.pages.dev/organization/ with its preview API base pointing to the staging backend.

This is not production readiness. Marketplace tenant isolation, live OIDC integration, external immutable audit export, operational SLO/alerting, independent security review, real-device UAT, load evidence, legal review, branch protection and production approvals remain open. Production D1 remains at migration 0040 and production was not deployed.
