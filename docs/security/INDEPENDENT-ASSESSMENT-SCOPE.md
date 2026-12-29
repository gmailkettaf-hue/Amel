# Amal independent security assessment scope

**Status:** Prepared for an independent assessor. No penetration test has been performed by this document.  
**Target:** Staging only, with synthetic accounts and isolated test data.  
**Production:** Out of scope for active testing; no production scanning, exploitation, load testing or data access is authorized by this scope.

## 1. Assessment objectives

- Validate authentication, session lifecycle, authorization and server-side role enforcement.
- Validate organization tenant isolation and prove that membership changes revoke access.
- Validate customer/artisan/admin privilege boundaries and all critical business workflows.
- Validate integrity and confidentiality of audit records, media, messages and exports.
- Validate Cloudflare Worker, D1, Pages, CI/CD and secret-handling controls.
- Validate resilience to concurrency, replay, abuse, malformed input and resource exhaustion.
- Verify that fixes are retested and that residual risks are explicitly accepted by the owner.

## 2. In-scope surfaces

### Identity and sessions
- Firebase Email/Password: registration, verification, password reset, disabled users, revocation, token expiry and session handoff.
- Google OAuth and any enabled social login; Facebook is not accepted as live until the Meta app and permissions are correctly configured.
- Organization OIDC: discovery, redirect URI validation, state, nonce, PKCE, JWKS, algorithm/key selection, audience/issuer/expiry, identity linking and membership deprovisioning.
- Role/permission checks: no client-supplied role, organization ID, header or claim may grant authorization.

### Organization workspace
- Organization creation and ownership transfer.
- Member invitation, role changes, suspension/removal and cross-organization access.
- Work orders, nested comments, invoices, audit chain, export and verification.
- IDOR/BOLA, guessed ULIDs, cross-tenant joins, pagination and cache-key scope.
- OIDC provider management and transaction replay/consumption.

### Marketplace and consumer flows
- Artisan profiles, services/offerings, customer requests, quotes, acceptance race conditions and service status transitions.
- Conversations, messages, mute/hide, reviews, notifications, favorites and account blocks.
- Reels, comments, reports, follows, media metadata, upload authorization and signed URLs.
- Advertising campaigns, creatives, event ingestion and admin moderation.
- Admin APIs, moderation actions and audit attribution.

### Backend and infrastructure
- Input validation, SQL parameterization, D1 transactions, idempotency and outbox/inbox/retry behavior.
- Paddle webhook signature verification, replay resistance and subscription-state transitions.
- CORS allowlists, CSP, HSTS, rate limits, abuse controls and error information leakage.
- OIDC discovery/JWKS outbound fetch validation and SSRF/DNS-rebinding resilience.
- Worker bindings/secrets, environment separation, logs/traces redaction and PII exposure.
- Backup encryption, restore integrity, rollback and migration compatibility.
- Dependency and build supply-chain controls, GitHub Actions permissions, artifact exposure and branch/environment protection.

## 3. Test restrictions

- Use only the isolated Staging and loadtest environments and approved synthetic test accounts.
- No real customer/artisan data, production secrets, live billing transactions or production database writes.
- Do not run destructive tests against shared Staging records without a disposable fixture and cleanup.
- Do not exceed the approved low-load profile without written owner approval; 500-VU and 5,000-VU tests remain manual-only.
- Do not enable paid services, R2, external exports or new vendor destinations during assessment without cost approval.
- Report suspected vulnerabilities privately; do not publish exploit details or customer data.

## 4. Required assessor deliverables

1. Signed scope and rules of engagement, assessor identity and independence declaration.
2. Test dates, exact target URLs/commit SHA/build and environment.
3. Methodology and coverage matrix against the surfaces above.
4. Findings with severity, CVSS vector, reproducible evidence, affected component and impact.
5. Clear distinction between confirmed vulnerability, hardening recommendation and untested area.
6. Remediation recommendation and compensating controls.
7. Retest results tied to exact fixed commit SHA.
8. Explicit residual-risk list and final assessment statement.

## 5. Release acceptance criteria

- No unresolved Critical or High findings.
- Medium findings either fixed and retested or formally accepted with owner, rationale and expiry.
- Tenant-isolation tests include cross-tenant read, list, create, update, delete, export, nested-resource and membership-revocation cases.
- Authentication tests include real-provider acceptance, not mocks alone.
- No Production test or customer data exposure.
- The final report is independently authored and stored in the release evidence repository.

## 6. Current known limitations to include in the report

- Marketplace tables remain shared/public-marketplace data, not certified as organization-private.
- Organization workspace routes have selected cross-tenant negative tests; this is not a complete system-wide tenant-isolation certification.
- OIDC has mocked-provider coverage but no real enterprise IdP acceptance.
- Firebase real-account lifecycle acceptance remains outstanding.
- Facebook remains blocked by Meta app configuration and permission approval.
- Audit hash chain and export are in D1; there is no independently controlled immutable archive.
- Staging sampled telemetry is enabled, but no useful request baseline, SLO, p95/p99 target or acknowledged on-call alert route has yet been evidenced.
- Production deployment and Production D1 remain intentionally unchanged.

This scope prepares an assessor engagement; it is not a security certification and does not close the independent review gate.
