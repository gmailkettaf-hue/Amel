# AMAL — Commercial Launch Gate
**Baseline:** Constitution v6.15  
**Market:** Sétif, Algeria  
**Current decision:** BLOCKED — marketplace production release remains blocked until its own required evidence and explicit owner approval are complete.

This gate separates successful builds/deployments from permission to operate a commercial marketplace. A gate is complete only when its evidence is linked in `docs/commercial-release-approval.json` and the owner explicitly approves the relevant release scope.

## Verified technical baseline
- AMAL CI on the pre-PWA baseline passed typecheck, lint, architecture validation, unit/integration coverage, Playwright E2E and workspace builds.
- Staging deployment and its health/API checks passed.
- Production encrypted-backup restore drill passed against a disposable EU D1 database; production D1 was not the restore target.
- Scheduled production integration smoke and staging CORS smoke passed on the recorded baseline.
- The production Worker and six Pages applications exist. Their existence does not establish complete marketplace readiness.
- PWA implementation exists across the apps; real-device update, rollback and cache-boundary acceptance remain open.

## Mandatory marketplace blockers

1. **Authentication provider validation:** Firebase Email/Password public registration, mandatory email verification and email password reset are approved by ADR-013; Google sign-in remains available; Facebook is incomplete and must not be presented as operational. Complete a real staging registration, verification, sign-in, password-reset and revocation journey with a dedicated test account. Confirm new users receive only the server-assigned customer role and existing roles cannot be escalated. Do not add SMS/OTP or another provider without a new ADR and explicit cost approval.
2. **Abuse controls:** application-level counters and nonce protections exist in the Accounts module; migration 0028 is merged but is not applied to production D1. Cloudflare Edge rate limiting for login, social nonce/authentication and handoff exchange remains blocked until account-specific pricing/entitlement is verified. The Workers Rate Limiting binding is approximate per Cloudflare location and is not a strict global limit. Do not enable any rate-limit product that may add cost without owner approval.
3. **Algerian personal-data compliance:** obtain a qualified legal review of Law 18-07 as amended by Law 25-11. Confirm the applicable ANPDP notification/authorization process, DPO, processing register, automated operation logs, consent and transparency notices, access/rectification/objection handling, breach response and cross-border transfer rules. Do not infer compliance from having a privacy page.
4. **E-commerce disclosures:** review the platform's exact legal role and publish the required legal supplier identity, contact details, commercial terms, service/offer information and any applicable registration, hosting/domain and consumer disclosures under Law 18-05.
5. **Media and Reels:** R2 is the selected media-storage provider and is configured for Staging; Mux is not part of the current runtime path. The complete artisan upload, draft, moderation, publish, feed and playback journey, signed sponsored inventory/impression/click integration, plus retention/deletion and cost guardrails, must pass before Reels are enabled in production. Do not enable paid transcoding or delivery services without explicit owner approval.
6. **PWA lifecycle:** all apps need versioned precache, safe activation without forced reload, no API/private-data caching, old-version retention on failed install, and update acceptance on real target devices.
7. **Operations:** Staging Workers observability is enabled on the Free plan; Production telemetry, external alert delivery, rollback rehearsal and accountable incident ownership remain unverified. Do not enable paid observability or export destinations without owner approval.
8. **User acceptance:** record complete real-user journeys for Customer, Artisan, Reels, Advertising and Admin, including authorization boundaries and recovery from network failures.
9. **Production approval:** verify required reviewers on the GitHub `production` Environment. Production deployment remains manually gated and is not authorized by this checklist.
10. **Repository governance:** enable GitHub branch protection/rulesets for `main`, require the passing CI status checks, prevent direct force-push/deletion, and verify the rules are active.

## Product scope boundaries
- Initial market: Sétif, Algeria.
- No online payment or custody of customer funds in MVP; customer and artisan settle service payments directly.
- One AMAL entry point; six independent frontend applications.
- Jobs & Recruitment remains planned, not delivered. Do not advertise it as available.
- Do not enable paid media, SMS or other paid services without explicit owner approval.

## Marketplace and enterprise release profiles

The release checker supports two distinct profiles:

- **Marketplace (default):** requires `operations`, `independent_security_and_legal_review`, `firebase_live_auth`, `repository_governance`, `marketplace_abuse_controls`, `marketplace_media_and_reels`, `marketplace_pwa` and `marketplace_user_acceptance`. These remain mandatory; separating enterprise gates does not waive marketplace safety, legal, operational or acceptance work.
- **Enterprise:** requires every marketplace gate plus `tenant_isolation`, `enterprise_identity` and `audit_export`. Do not sell or describe Amal as an enterprise-ready multi-tenant platform until these enterprise-specific controls are independently verified.

The marketplace and enterprise decisions/owner approvals are separate in `docs/commercial-release-approval.json`. Both currently remain **BLOCKED** with owner approval false. No status has been promoted to verified by this profile separation. To validate enterprise readiness explicitly, run `node scripts/check-commercial-release.mjs --profile enterprise`; production workflows use the marketplace profile by default. Any future enterprise deployment workflow must pass `--profile enterprise` explicitly.

## Evidence ledger

The machine-readable source of truth is `docs/commercial-release-approval.json`. Every gate required by the selected profile must have `status: "verified"` and at least one non-empty evidence reference. The selected profile's owner approval must contain an explicit approver, timestamp and approved scope. The production workflow runs `scripts/check-commercial-release.mjs` before any production backup, migration or deployment step and fails closed otherwise.

## Legal references for counsel review
- Algerian Law 18-07 on personal-data protection, as amended by Law 25-11 (24 July 2025).
- Algerian Law 18-05 on electronic commerce.
- ANPDP official portal: https://portail.anpdp.dz/
- The references above identify review scope; this document is not a legal opinion.

## Live operational gate correction — 2026-12-24

- The earlier statement that native Worker observability was enabled is superseded. Staging observability is now enabled on the Free plan; Production telemetry and alert delivery remain unverified. Verify query-string redaction, export scope and alert delivery before commercial launch, without enabling paid services without approval.
- Production Worker version and D1 migration ledger lag current main/staging. No production deployment or migration is approved by this audit.
- Staging contains a `STAGING_OTP_BYPASS` secret binding whose value must be checked to ensure the bypass is not active outside a controlled test.

## Enterprise sale gate — mandatory, separate from marketplace launch

AMAL must not be described, priced, or sold as an enterprise-ready multi-tenant platform until all of the following are verified with evidence:

1. **Tenant isolation:** inventory every tenant-owned table, API read/write, search, notification, scheduled job, export, cache key, idempotency scope, and object-storage path. Enforce tenant scope server-side, backfill existing records with an approved reversible migration, and pass cross-tenant negative tests for every path.
2. **Enterprise identity:** complete OIDC Authorization Code + PKCE with issuer/audience/signature/JWKS validation, state and nonce protection, safe account linking, session revocation, and organization membership provisioning/deprovisioning. SAML/SCIM remain out of scope unless a signed pilot requires them.
3. **Audit evidence:** cover all privileged and sensitive operations, verify the hash chain, export checkpoints to separately controlled immutable storage, test restoration and retention, and restrict audit access.
4. **Authorization:** enforce organization-scoped RBAC/ABAC on every backend operation; test denied cross-organization access and approval thresholds.
5. **Independent review:** complete security testing, migration rehearsal, rollback rehearsal, and legal/privacy review before any enterprise customer data is accepted.

The organization schema, membership guard, D1 hash-chain audit foundation, and OIDC Authorization Code + PKCE implementation are foundations only. OIDC providers remain disabled by default; no live enterprise identity-provider integration, account lifecycle/deprovisioning exercise, or production secret-rotation test has been completed. These code foundations do not satisfy the gates by themselves. Enterprise status remains **BLOCKED** until each enterprise-specific gate has non-empty evidence in the release approval ledger and explicit enterprise owner approval. The organization workspace UI is present in Amal Core, but its automated E2E test uses mocked API responses; no real staging organization, live OIDC provider, or production data migration has been verified.

## Staging evidence — 2026-12-29 and 2026-12-30

Staging-only enterprise foundation deployment completed successfully. Migrations 0041–0046 were applied to `amal-staging`, foreign-key check was clean, encrypted backups were uploaded for the main and Community staging D1 databases, and both staging Workers passed smoke tests. The latest Staging deployment also completed successfully with the R2 binding and migration 0047 applied.

The Production Backup Restore Drill run 52710144749 completed successfully against a disposable EU D1 database. It did not modify `amal-production` and did not deploy a Worker. Production remains untouched; marketplace and enterprise release decisions remain **BLOCKED** pending their respective evidence and owner approvals.

## Fail-closed production gate — 2026-12-30

All production deployment workflows invoke `scripts/check-commercial-release.mjs` before any production backup or deployment. The checker now defaults to the marketplace profile, which excludes only the three enterprise-specific gates while retaining all marketplace operational, legal/security, Firebase, governance, abuse-control, media/Reels, PWA and user-acceptance gates. It also requires a separate explicit marketplace owner approval. The enterprise profile adds tenant isolation, live enterprise identity and immutable audit-export requirements and uses a separate enterprise owner approval.

The workflows also verify exact-commit AMAL CI and CodeQL and run inside the GitHub `production` Environment. Marketplace production remains blocked because its current ledger gates and owner approval are still blocked. This change does not approve a release or authorize production deployment.

See `docs/ENTERPRISE_BLOCKER_CLOSURE_2026-12-29.md` for the enterprise evidence register. The gate checker self-tests both profiles, blocked gates and missing owner approval.

## Technical-only production deployment — 2026-12-30

The manual `AMAL Production Deploy` workflow supports an explicitly acknowledged technical deployment without changing the commercial release ledger. This path removes the commercial approval checker from the deployment workflow only; it does not mark any commercial gate verified, record owner launch approval, or authorize public/commercial launch.

The technical deployment still requires:
- Manual dispatch from `main` with the technical-only acknowledgement set to true.
- Successful AMAL CI and CodeQL runs on the exact deployment commit.
- A successful production backup restore drill on that exact commit and `main`.
- The GitHub `production` Environment approval.
- A fresh encrypted production D1 backup before migrations or Worker deployment.
- Post-deployment health, API and CORS checks.

The workflow deploys the backend Worker and applies its production D1 migrations. Incomplete marketplace capabilities must remain disabled; this technical path is not acceptance evidence for Firebase live auth, Reels, PWA, legal/security review, abuse controls or user acceptance. The machine-readable marketplace and enterprise decisions remain **BLOCKED** until their evidence and separate owner approvals are genuinely complete.


## Temporary direct technical deployment mode — 2026-12-31

- بناءً على توجيه المالك، أزيلت من مساري `AMAL Unified Production Deploy` و`AMAL Production Deploy` متطلبات CI/CodeQL/restore-drill السابقة ونسخ D1 المشفرة المسبقة قبل النشر.
- أصبح Unified Production Deploy يقبل dispatch من `main` دون إدخال technical acknowledgement أو restore-drill run ID، مع بقاء بناء التطبيقات والتحقق من إعدادات Core وبيانات الاعتماد، وتطبيق migrations عند اختيار Backend، وفحوص HTTP بعد النشر.
- هذا تغيير في بوابات النشر التقنية فقط؛ لا يغيّر سجل الأدلة التجارية أو يثبت استيفاء المتطلبات القانونية/الأمنية أو قبول المستخدمين، ولا يحوّل قرار الإطلاق التجاري إلى Approved.
- لا تزال موافقة GitHub Environment `production` مطبقة، كما تبقى مفاتيح Cloudflare وإعدادات Firebase المطلوبة وفحوص صحة الخدمة شروطاً تشغيلية.
- لا يُنشأ أي backup تلقائي قبل هذا المسار. هذا يزيد مخاطر فقد البيانات أو صعوبة الاستعادة عند فشل migration؛ يجب أخذ نسخة احتياطية يدوياً قبل أي تغيير بيانات لا رجعة فيه.
