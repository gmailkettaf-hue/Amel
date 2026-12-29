# AMAL — Commercial Launch Gate
**Baseline:** Constitution v6.15  
**Market:** Sétif, Algeria  
**Current decision:** BLOCKED — do not declare a commercial launch or run the production deployment workflow.

This gate separates successful builds/deployments from permission to operate a commercial marketplace. A gate is complete only when its evidence is linked in `docs/commercial-release-approval.json` and the owner explicitly approves the release.

## Verified technical baseline
- AMAL CI on the pre-PWA baseline passed typecheck, lint, architecture validation, unit/integration coverage, Playwright E2E and workspace builds.
- Staging deployment and its health/API checks passed.
- Production encrypted-backup restore drill passed against a disposable EU D1 database; production D1 was not the restore target.
- Scheduled production integration smoke and staging CORS smoke passed on the recorded baseline.
- The production Worker and six Pages applications exist. Their existence does not establish complete marketplace readiness.
- PWA silent-update parity is being added across all seven apps; do not mark it verified until the new CI run and real-device lifecycle acceptance pass.

## Mandatory blockers

1. **Authentication provider validation:** Firebase Email/Password public registration, mandatory email verification and email password reset are approved by ADR-013; Google sign-in remains available; Facebook is incomplete and must not be presented as operational. Complete a real staging registration, verification, sign-in, password-reset and revocation journey with a dedicated test account. Confirm new users receive only the server-assigned customer role and existing roles cannot be escalated. Do not add SMS/OTP or another provider without a new ADR and explicit cost approval.
2. **Abuse controls:** application-level counters and nonce protections exist in the Accounts module; migration 0028 is merged but is not applied to production D1. Cloudflare Edge rate limiting for login, social nonce/authentication and handoff exchange remains blocked until account-specific pricing/entitlement is verified. The Workers Rate Limiting binding is approximate per Cloudflare location and is not a strict global limit. Do not enable any rate-limit product that may add cost without owner approval.
3. **Algerian personal-data compliance:** obtain a qualified legal review of Law 18-07 as amended by Law 25-11. Confirm the applicable ANPDP notification/authorization process, DPO, processing register, automated operation logs, consent and transparency notices, access/rectification/objection handling, breach response and cross-border transfer rules. Do not infer compliance from having a privacy page.
4. **E-commerce disclosures:** review the platform's exact legal role and publish the required legal supplier identity, contact details, commercial terms, service/offer information and any applicable registration, hosting/domain and consumer disclosures under Law 18-05.
5. **Media and Reels:** no storage/transcoding provider or paid media service is approved. Reels/media must remain limited or disabled until a provider architecture, moderation, security, retention/deletion, delivery and cost are approved and verified.
6. **PWA lifecycle:** seven apps need versioned precache, safe activation without forced reload, no API/private-data caching, old-version retention on failed install, and update acceptance on real target devices.
7. **Operations:** Cloudflare reports Workers Logs and Traces disabled for staging and production; external alert delivery and incident ownership remain unverified. Configure alert delivery, on-call/escalation ownership and test the incident runbook.
8. **User acceptance:** record complete real-user journeys for Customer, Artisan, Reels, Advertising and Admin, including authorization boundaries and recovery from network failures.
9. **Production approval:** verify required reviewers on the GitHub `production` Environment. Production deployment remains manually gated and is not authorized by this checklist.
10. **Repository governance:** enable GitHub branch protection/rulesets for `main`, require the passing CI status checks, prevent direct force-push/deletion, and verify the rules are active. The current API state reports no rulesets and `main` protection disabled.

## Product scope boundaries
- Initial market: Sétif, Algeria.
- No online payment or custody of customer funds in MVP; customer and artisan settle service payments directly.
- One AMAL entry point; six independent frontend applications.
- Jobs & Recruitment remains planned, not delivered. Do not advertise it as available.
- Do not enable paid media, SMS or other paid services without explicit owner approval.

## Evidence ledger
The machine-readable source of truth is `docs/commercial-release-approval.json`. Every gate must have `status: "verified"` and a non-empty evidence reference. The owner approval fields must also be complete. The production workflow runs `scripts/check-commercial-release.mjs` before any production backup, migration or deployment step and fails closed otherwise.

## Legal references for counsel review
- Algerian Law 18-07 on personal-data protection, as amended by Law 25-11 (24 July 2025).
- Algerian Law 18-05 on electronic commerce.
- ANPDP official portal: https://portail.anpdp.dz/
- The references above identify review scope; this document is not a legal opinion.


## Live operational gate correction — 2026-12-24

- Cloudflare API currently reports Workers Logs and Traces disabled for both staging and production; `logpush=false`. The prior statement that native Worker observability is enabled is superseded. Enable and verify logs/traces, query-string redaction, external export and alert delivery before commercial launch.
- Production Worker version 12 and production D1 migration ledger (21 records) lag current main/staging. Current main uses schema objects absent from production; no production deployment or migration is approved by this audit.
- Staging contains a `STAGING_OTP_BYPASS` secret binding whose value must be checked to ensure the bypass is not active outside a controlled test.

## Enterprise sale gate — mandatory, separate from marketplace launch

AMAL must not be described, priced, or sold as an enterprise-ready multi-tenant platform until all of the following are verified with evidence:

1. **Tenant isolation:** inventory every tenant-owned table, API read/write, search, notification, scheduled job, export, cache key, idempotency scope, and object-storage path. Enforce tenant scope server-side, backfill existing records with an approved reversible migration, and pass cross-tenant negative tests for every path.
2. **Enterprise identity:** complete OIDC Authorization Code + PKCE with issuer/audience/signature/JWKS validation, state and nonce protection, safe account linking, session revocation, and organization membership provisioning/deprovisioning. SAML/SCIM remain out of scope unless a signed pilot requires them.
3. **Audit evidence:** cover all privileged and sensitive operations, verify the hash chain, export checkpoints to separately controlled immutable storage, test restoration and retention, and restrict audit access.
4. **Authorization:** enforce organization-scoped RBAC/ABAC on every backend operation; test denied cross-organization access and approval thresholds.
5. **Independent review:** complete security testing, migration rehearsal, rollback rehearsal, and legal/privacy review before any enterprise customer data is accepted.

The organization schema, membership guard, D1 hash-chain audit foundation, and OIDC Authorization Code + PKCE implementation are foundations only. OIDC providers remain disabled by default; no live enterprise identity-provider integration, account lifecycle/deprovisioning exercise, or production secret-rotation test has been completed. These code foundations do not satisfy the gates by themselves. Status remains **BLOCKED** until each gate has non-empty evidence in the release approval ledger and explicit owner approval. The organization workspace UI is now present in Amal Core, but its automated E2E test uses mocked API responses; no real staging organization, live OIDC provider, or production data migration has been verified.


## Staging evidence — 2026-12-29

Staging-only enterprise foundation deployment completed successfully. Migrations 0041–0046 are applied to `amal-staging`, foreign-key check is clean, encrypted backups were uploaded for the main and Community staging D1 databases, both staging Workers passed smoke tests, and the Core organization workspace preview is available at https://staging-deploy.amal-core.pages.dev/organization/ with API requests directed to the staging Worker.

Production remains untouched: its D1 migration ledger is still at 0040, and no production Worker or Pages deployment was performed. Enterprise readiness remains **BLOCKED** pending the remaining isolation, identity, audit-export, operational, security, legal and acceptance gates.


## Fail-closed production gate — 2026-12-29

All production deployment workflows invoke `scripts/check-commercial-release.mjs` before any production backup or deployment, including the unified release, backend, Community and legacy Pages redirect workflows. The checker requires all seven enterprise gates to be verified with non-empty evidence and an explicit owner approval record in `docs/commercial-release-approval.json`. The workflows also verify exact-commit AMAL CI and CodeQL and run inside the GitHub `production` Environment. The repository-governance gate remains blocked until the owner verifies main branch rules and Environment reviewer/self-review settings in GitHub Settings; the connected GitHub API cannot inspect or change those settings. The current approval ledger deliberately remains **BLOCKED**.

See `docs/ENTERPRISE_BLOCKER_CLOSURE_2026-12-29.md` for the exact state and required evidence. The gate checker is fail-closed and its validation logic is self-tested in CI.
