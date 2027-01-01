# AMAL Enterprise Transformation — Phase 0 Audit

**Repository:** `gmailkettaf-hue/Amel`  
**Branch / baseline:** `ui-launcher`  
**Exact baseline:** `b0da9edaeae75033e3a31e48c6576891311d44c0`  
**Audit date:** 2027-01-01  
**Mode:** Read-only source and repository audit. No application source, schema, secret, environment, or production resource was changed in this phase.

## 0. Executive result

AMAL already has substantial foundations: a pnpm TypeScript monorepo, strict TypeScript base settings, Cloudflare Workers/Pages, D1 migrations, module ownership maps, route/schema validators, module public entry points, Vitest, Playwright, dependency auditing, migration documentation checks, encrypted backup scripts, restore-drill workflows, and a fail-closed commercial gate.

The repository is **not yet evidenced as a complete sellable enterprise product**. The most important gaps are not a lack of frameworks. They are gaps in auth-origin/CSRF enforcement, CI merge enforcement, completeness of architecture/migration validators, release and environment evidence, operational alert ownership, and team handoff governance.

This phase does **not** certify every source line as reviewed. It combines a current recursive tree inventory, full reads of core architecture/configuration and critical authentication/security/migration/CI paths, and reconciliation against existing dated source/security/operations audits. The remaining per-file line-by-line review is explicitly tracked below. Do not treat this report as a security certification.

## 1. Repository inventory at the exact baseline

Recursive Git tree at `b0da9edaeae75033e3a31e48c6576891311d44c0` returned 955 entries, 795 blobs, and no truncated tree response.

| Area | Observed inventory |
|---|---:|
| TypeScript files | 295 |
| TSX files | 128 |
| JavaScript files | 18 |
| CSS files | 39 |
| SQL migrations (backend) | 52 |
| GitHub workflow files | 26 |
| Backend source/test files | 166 |
| Backend modules with `module.md` and `index.ts` | 16 |
| Frontend/backend package workspaces | 10 |
| Vitest configs | 9 |
| Playwright config | 1 |

The TypeScript base config enables `strict: true`. `apps/backend` and `apps/amal` also extend strict settings. The root workspace includes all `apps/*` and `shared/*`.

### Current backend module inventory

Accounts, Admin, Advertising, Artisans, Billing, Catalog, Customers, Messaging, Notifications, Organizations, Quotes, Reels, Requests, Reviews, Services, Support.

The current Constitution target also describes Jobs & Recruitment, but the current backend tree has no Jobs module. This is a planned domain, not a delivered backend module. Billing and Support are present and must be reflected in the canonical module map.

### Existing quality controls observed in source

- Root commands for TypeScript, ESLint, Vitest, architecture validation, workspace builds, Playwright, bundle budgets, and PWA verification.
- Backend architecture validator checks table ownership/classification, selected cross-module imports, route guard ordering, module public entry points/docs, direct outbox writes, and selected D1 batch placement.
- CI includes high/critical dependency audit, TypeScript, lint, backup-script self-test, commercial-gate self-test, context validation, architecture validation, migration validation, unit/integration tests, Playwright, workspace builds, unified build verification, bundle budgets, and PWA output checks.
- Encrypted D1 backup and disposable-database restore-drill workflows exist.
- Six PWA-enabled apps have build-level safe-update verification documented; real-device acceptance remains open in the current maintainability register.

## 2. Prioritized findings

### P2 — Lower-level security design document is stale about CSRF headers (not a confirmed vulnerability)

**Authority and evidence**
- Constitution v6.22 sections 2/5.2 and line 82 define the current browser contract: Refresh Token in a first-party HttpOnly Cookie, and exact Origin validation on `/refresh` and `/logout`. No custom `X-AMAL-CSRF` header is specified.
- Accepted ADR-018 matches that narrower Origin requirement.
- `docs/quality/SECURITY_DESIGN_STAGE_2_2026-12-31.md` describes a broader custom `X-AMAL-CSRF` requirement across login/social/Firebase/handoff/refresh/logout. That lower-level document conflicts with the Constitution and ADR.
- `apps/backend/src/http.ts` uses an exact CORS allowlist; `apps/backend/src/modules/accounts/accounts.routes.ts` applies `cookieOriginAllowed` to refresh/logout. The current implementation matches the higher-authority contract.
- CORS does not allow `X-AMAL-CSRF`, but that is not a code defect while the authoritative contract does not require the header.

**Required closure:** Update the Stage 2 security design document to match Constitution v6.22 and ADR-018. Keep tests for missing, null, untrusted and allowed Origin on refresh/logout. Do not introduce a custom header or broaden endpoint requirements without a superseding ADR/Constitution decision.

**Priority:** P2 documentation/decision drift. No CSRF exploit was established by this review.
### P1 — CI does not run on pull requests

**Evidence:** `.github/workflows/ci.yml` is triggered by `push: branches: [main]` and `workflow_dispatch`; there is no `pull_request` trigger in this workflow. The CodeQL workflow is also manual-only.

**Risk:** A proposed branch/PR workflow is not automatically checked by the principal CI workflow. The successful feature-branch staging workflow does run the full validation suite on pushes to `ui-launcher`, but it does not establish that arbitrary PRs are protected by required checks. The current branch protection/ruleset state is not proven by this repository file.

**Required closure:** Add a least-privilege PR validation trigger, verify fork-safe behavior and permissions, enable and confirm required-check rules, and schedule/trigger CodeQL on supported events. Do not claim merge protection based on workflow YAML alone.

**Priority:** P1 for team delivery governance.
### P0 — CI does not run on pull requests

**Evidence:** `.github/workflows/ci.yml` is triggered by `push: branches: [main]` and `workflow_dispatch`; there is no `pull_request` trigger in this workflow.

**Risk:** A proposed branch/PR workflow is not automatically checked by the principal CI workflow. A passing main push after merge is too late to prevent an invalid merge. The current branch protection/ruleset state is not proven by this repository file.

**Required closure:** Add a least-privilege PR validation trigger, verify fork-safe behavior and permissions, then confirm repository required-check rules are actually enabled and block merge. Do not claim merge protection based on workflow YAML alone.

**Priority:** P0 for team delivery governance.

### P1 — Migration validation is incomplete and does not detect version-prefix collisions

**Evidence:** `scripts/validate-migrations.mjs` only scans filenames matching `004[1-9]_*.sql`. It therefore does not validate the full migration history and will stop checking future migrations numbered 0050 and above. It does not check unique numeric prefixes or monotonic/explicit migration order. The current tree contains duplicate prefixes 0020, 0021, and 0047; 0020's Reel file is a no-op explaining that the change moved to 0023, while the other duplicate pairs contain separate schema changes.

**Risk:** Future migrations may bypass additive/rollback-documentation checks; migration ordering and environment ledger reconciliation become harder to reason about. Existing migration filenames must not be renamed without comparing all remote D1 ledgers.

**Required closure:** Validate every migration file; validate matching rollback documentation for every new migration; detect and explicitly account for existing duplicate prefixes; add a deterministic migration inventory/order test. Preserve every applied filename and reconcile staging/production/loadtest ledgers before any migration or deploy.

**Priority:** P1, with production deployment remaining subject to the existing schema-drift gate.

### P1 — Backend module-boundary enforcement has identifiable bypass classes

**Evidence:** `scripts/module-boundaries.ts` resolves only relative import specifiers. The architecture validator extracts imports with a regular expression and checks relative cross-module imports. This is useful but does not prove that package aliases, non-relative aliases, computed/dynamic imports, or every TypeScript import form cannot reach private module implementation files. The validator also applies its backend route-guard inspection to source patterns rather than proving route behavior at runtime.

**Risk:** A future refactor can bypass the intended public `index.ts` contract without an obvious failing architecture check.

**Required closure:** Resolve TypeScript module specifiers using the compiler's module resolver and configured path aliases; cover static imports, re-exports, and literal dynamic imports; fail closed on unresolved internal aliases. Add fixtures for bypass cases. Keep runtime authorization tests separate from static route-shape checks.

**Priority:** P1.

### P1 — Governance and handoff files required by the approved enterprise proposal are absent

**Evidence:** No root or `.github/CODEOWNERS`, `CONTRIBUTING.md`, root `ARCHITECTURE.md`, or `docs/architecture/ARCHITECTURE.md` exists at the baseline. No per-workspace `README.md` exists for the ten app workspaces. The backend has 16 `module.md` files, which are a useful starting point.

**Risk:** Ownership, contribution rules, setup expectations, and workspace boundaries depend on tribal knowledge or broad project documents. CODEOWNERS cannot enforce review ownership until real GitHub users/teams are mapped.

**Required closure:** Define actual maintainers/teams with the owner; add CODEOWNERS only for confirmed identities; create concise root architecture index, contribution guide, and workspace READMEs with purpose, owner, commands, environment bindings, dependencies, contracts, tests, and operational notes.

**Priority:** P1.

### P1 — README deployment topology conflicts with the current unified-SPA architecture

**Evidence:** `CONSTITUTION.md` describes one unified SPA on the Core Pages origin with internal workspaces and legacy-origin redirects. Root `README.md` still describes independently built/deployed frontends and lists seven independent production URLs as current product surfaces.

**Risk:** A new developer or AI agent can follow stale deployment instructions, change the wrong app entry point, or mistake legacy URLs for the current canonical topology.

**Required closure:** Reconcile README and current project-state docs against the actual current workflow and exact deployed SHA. Distinguish canonical unified origin from legacy redirects and keep a clear legacy retirement/rollback note.

**Priority:** P1.

### P1 — Firebase session validation has weaker bounded-network guarantees than OIDC

**Evidence:** `apps/backend/src/modules/accounts/services/firebase-auth.service.ts` performs JWKS and account-status fetches without an explicit `AbortSignal.timeout`, while the OIDC service applies 7-second timeouts to discovery, token exchange, and JWKS requests.

**Risk:** Slow or stalled upstream calls can consume Worker request time and degrade authentication availability. This is an availability/reliability gap, not evidence that token signature validation is absent.

**Required closure:** Add bounded timeouts and safe response-size/error handling to external Firebase calls; test timeout, malformed payload, non-2xx, key rotation, disabled account, and revoked session. Confirm timeout values against provider latency and Worker limits.

**Priority:** P1.

### P1 — Operational readiness is documented but not uniformly evidenced

**Evidence:** Existing operations/release documents record isolated D1 backup/restore workflows and staging drills, but also identify disabled Worker Logs/Traces/Logpush in the last documented provider audit, missing external alert delivery/on-call acknowledgement, production schema drift from source, and incomplete real-device/user acceptance. The docs explicitly warn that production migration/deploy must remain blocked until the schema/backup/deploy sequence is approved and verified.

**Risk:** A product may pass source CI while operators cannot reliably detect, diagnose, restore, or safely roll forward a production incident.

**Required closure:** Refresh live provider evidence at the time of release; run and retain recent restore-drill artifacts; define RPO/RTO and incident ownership; configure and test actionable alerts; reconcile all D1 migration ledgers and schema objects; verify rollback procedure. Do not change provider settings or production data during code audit.

**Priority:** P0 for production release; P1 for engineering preparation.

### P2 — Coverage diagnostics omit several app workspaces

**Evidence:** CI uploads coverage diagnostics only from Customer, Artisan, Admin, and unified AMAL paths. Core, Reels, Advertising, and Community have test configuration or package test scripts but are not included in that artifact path list. Community Backend has no package-level test script in its manifest.

**Risk:** Coverage visibility is uneven and some runtime contracts may have no repeatable test command.

**Required closure:** Establish an explicit test inventory per workspace; add missing test commands only where meaningful; upload all actual coverage outputs; define risk-based thresholds rather than chasing a vanity global percentage.

**Priority:** P2.

### P2 — Duplicate source/configuration and legacy workspace ownership need traceable disposition

**Evidence:** The earlier exact-content hash audit found 30 duplicate-content groups (89 files), including 15 identical files shared between `apps/core` and `apps/amal`. The current workspace still contains both `@amal/core` and `@amal/amal`; the unified shell uses `apps/amal`.

**Risk:** Duplicated Pages functions, manifests, redirects, CSS and workspace code can drift. Blind consolidation can break legacy redirects, standalone builds, or rollback.

**Required closure:** Produce an import/workflow/Pages-project/redirect/rollback dependency map for every duplicate group. Keep the canonical unified SPA and explicit legacy compatibility paths; remove only copies proven unreferenced by all active workflows and rollback plans.

**Priority:** P2 after P0 auth and CI controls.

### P2 — Branding and commercial due diligence are not yet evidenced as complete

**Evidence:** The approved enterprise proposal requires a configurable product identity and commercial handoff materials. Current inventory includes commercial/legal documents and environment-specific values in Wrangler configuration, but no verified complete branding configuration contract, third-party license inventory, service/account ownership matrix, or current cost schedule was established in this read-only source pass.

**Risk:** White-label/domain changes can require source edits; a buyer/team may not know which services, contracts, licenses, and recurring costs are required.

**Required closure:** Design a typed public branding/config contract separated from secrets and environment bindings; inventory direct/transitive package licenses and media/assets/font rights; document accounts, resource owners, plans, recurring/usage costs, data regions, domains, renewal and exit/export procedures. Do not place secrets in the handoff.

**Priority:** P2 before sale/transfer.

## 2A. Expanded file-level review and newly confirmed findings — 2027-01-01

### Review coverage at this snapshot

At `911f30d1082e250fb24d29008f27066badf55009`, the recursive tree has 955 entries and is not truncated. The following content sets were fetched from Git blobs and inspected with structural/pattern checks; selected security-critical files were also read line-by-line:

- 322 production source/config files under `apps/` (TS/TSX/JS/JSX/MJS/CJS/CSS/SCSS; test/spec files excluded).
- 29 production source files under `shared/`.
- 113 test/spec files.
- 56 SQL files: 52 Backend migrations, two Community migrations, one development seed and one FTS rebuild script.
- 25 GitHub workflow files.
- 19 files under `scripts/`.
- 93 documentation files were inventoried and their headings/status markers scanned; key authority/security/release/operations documents were read in detail.
- 17 package manifests, root TypeScript/ESLint/Playwright configuration, Wrangler configs, and six environment example files were inspected.

This is broader than the initial pass but is not a claim that every line in every 795-blob repository file has received a manual semantic review. Binary assets require provenance/license review rather than line review. Remaining manual review is tracked in Section 5.


## 2B. Production data and media verification — read-only Cloudflare evidence

### P0 — Production already contains an automatically seeded public artisan directory and portfolio media without completed data-governance evidence

**Read-only live evidence**
- Production D1 migration ledger confirms `0034_seed_setif_artisan_directory.sql`, `0035_fix_setif_artisan_directory_profiles.sql`, and `0036_artisan_portfolio_interactions.sql` are applied.
- Read-only aggregate queries returned: 310 directory accounts; 310 directory artisan profiles; 310 profiles with `approval_status='approved'` and `is_available=1`; 310 active directory service offerings; 16 active portfolio items.
- No names, phone numbers, email addresses, or individual records were extracted or included in this report.
- The public Artisan API returns approved/available profiles and active offerings without authentication (`apps/backend/src/modules/artisans/artisans.routes.ts`, lines 27–36 and 40–51). Public portfolio reads are also exposed by the portfolio routes for active approved profiles.
- `0034` labels the records as user-supplied and intentionally excludes synthetic phone/email/password columns. The repository does not contain a record-level source/provenance/consent/accuracy/opt-out register establishing that every named person authorized a public profile.
- `0036` inserts 15 image URLs and one video URL as active portfolio items for the first directory profile. The corresponding media files exist in the repository's root `public/artisans/artisan-001/` directory.
- `apps/backend/src/modules/artisans/module.md` says the sample media seed is source-only until separately approved for an environment. This is contradicted by the live migration ledger: the migration was applied to Production.
- `docs/legal/ALGERIA-PRIVACY-REVIEW.md` records that the processing register is not approved, the Arabic privacy notice requires drafting/review, and counsel approval is still required. The published privacy page describes user-provided professional profiles generally but does not establish the legal basis/provenance for this imported directory.

**Risk:** Personal names, commune/profile data and associated media are already publicly eligible. The repository does not evidence consent/legal basis, accuracy verification, content rights, or a data-subject removal path specific to the imported dataset. A source-only statement did not prevent a production migration from applying the seed.

**Required closure (no destructive action during this audit):**
1. Reconcile the original user-supplied source file and provenance for all 310 entries; establish the legal basis and notice/consent status for each source category.
2. Verify profile accuracy and whether each person is actually a practicing artisan and wishes to be publicly listed; do not treat a directory import as proof of an account claim or identity verification.
3. Verify rights/permission for the 15 portfolio images and video, including depicted people and creator rights; retain evidence.
4. Confirm an effective opt-out/access/correction/deletion process for directory-only accounts that cannot sign in with synthetic legacy identifiers.
5. Have qualified Algerian counsel approve the data processing register, notice, retention and cross-border processing before further commercial exposure.
6. Only after the owner approves the remediation plan, decide whether to keep, correct, unpublish or remove any affected records. Do not issue a blind delete or destructive migration.

**Priority:** P0 release blocker. Production data was inspected read-only; no records were changed.


### P1 — Directory-backed artisan accounts have no login identity or implemented claim path

**Read-only live evidence**
- Production aggregate query returned 310 directory accounts, all active, with `phone IS NULL`, `email IS NULL`, and `firebase_uid IS NULL` (310 in each null category).
- The seed uses synthetic `phone_legacy` identifiers, not user contact channels.
- The public account registration/authentication implementation creates a new account for an unlinked Firebase identity and assigns the customer role. The inspected Accounts module has no directory-account claim/link route or verified ownership proof flow.
- The Artisan API test explicitly treats `directory-310-001` as a public directory profile, but tests do not demonstrate that the listed person can authenticate and claim it.

**Risk:** A listed artisan can be publicly represented by an active profile but cannot sign in to manage it through the standard phone/email/Firebase paths. A real artisan who signs up may receive a separate customer account, creating duplicate identities and a difficult correction/deletion process.

**Required closure:** Decide whether directory-only profiles are intentionally public listings or claimable accounts. If claimable, implement a proof-based claim flow using a verified channel that is independently tied to the source record; never link by display-name equality. If directory-only, keep them out of authenticated-account semantics and clearly document how the subject can claim, correct, opt out, or request removal. Test collision, wrong claimant, duplicate claim, revoked claim and account merge behavior.

**Priority:** P1, linked to the P0 data-governance gate above.


### P1 — Unified AMAL build does not include the root artisan media directory referenced by Production records

**Evidence**
- The 16 active portfolio rows point to `/artisans/artisan-001/...`.
- The files are stored under repository-root `public/artisans/artisan-001/`.
- `apps/amal/vite.config.ts` sets `publicDir: "../core/public"`, which resolves to `apps/core/public`; the recursive tree contains no `apps/core/public/artisans/` directory.
- The legacy Customer Vite config explicitly uses `publicDir: "../../public"` and a copy overlay for the root public assets, but the unified AMAL config does not.

**Risk:** The unified Pages build is not configured to package the root artisan media files, so the seeded portfolio URLs are expected to be missing from the canonical unified origin unless another deployment layer supplies them. Existing staging route checks verify HTML/API routes but do not verify these media paths.

**Required closure:** Confirm the built `apps/amal/dist/artisans/` contents and request status for every seeded asset on the exact staging preview. Then choose one canonical media asset location and add a build assertion for referenced media paths. Preserve existing media files and avoid duplicate public copies.

**Priority:** P1 functional defect and content-integrity issue.


### Additional findings

#### P1 — Root test command omits nine existing test files

**Evidence:** Root `package.json` runs recursive package test scripts and then explicitly invokes only four standalone tests. `shared/ui/package.json` has no `test` script, so eight shared UI test files other than `shared/ui/src/index.test.ts` are not run by the root command. `apps/community-backend/package.json` also has no `test` script; its `community.auth.test.ts` is not in the root explicit test list (only `request-id.test.ts` is).

**Risk:** Test files exist and can create a misleading impression of coverage, while the default CI command does not execute all of them.

**Required closure:** Add a test command to the two affected packages or explicitly include the missing files in the root command. Confirm that every test/spec file is either executed or deliberately excluded with a documented reason. Do not infer test coverage from file count.

**Priority:** P1.

#### P1 — External authentication/payment fetches lack explicit bounded timeouts

**Evidence:** Firebase JWKS and account-status fetches in `apps/backend/src/modules/accounts/services/firebase-auth.service.ts` (lines 63 and 128) have no explicit AbortSignal timeout. Google/Facebook provider fetches in `social-auth.providers.ts` (lines 86, 169 and 184) have no explicit timeout. Paddle checkout fetch in `billing/paddle.routes.ts` (line 167) has no explicit timeout. The inspected OIDC service does apply explicit timeouts to outbound requests.

**Risk:** Slow upstream calls can consume Worker request time and degrade login/checkout availability. This is a resilience/availability finding, not evidence that signature or issuer validation is missing.

**Required closure:** Apply consistent bounded timeouts and safe failure handling to provider calls; test timeout, malformed response, oversized response, non-2xx and retry/unknown-outcome behavior. Preserve Paddle's idempotency semantics when a timeout leaves provider outcome uncertain.

**Priority:** P1.

#### P1 — Production deployment workflows do not visibly invoke the commercial release gate

**Evidence:** `.github/workflows/deploy-production.yml` can apply production D1 migrations and deploy the Backend from `main`; `.github/workflows/deploy-unified.yml` can deploy Backend and/or unified Pages from `main`. Neither invokes `scripts/check-commercial-release.mjs` or checks the approval document before the production mutation. The CI workflow only runs the script's self-test. The separate Community production workflow also does not visibly invoke the commercial approval script, though it requires an exact-commit restore drill.

**Risk:** A manually dispatched production workflow may bypass the repository's documented fail-closed commercial release profile unless GitHub Environment protection independently supplies the missing gate. Environment reviewer/ruleset configuration is not established by YAML alone.

**Required closure:** Establish one explicit technical-vs-commercial gate contract for every production deployment entry point. If production deployment is allowed technically before commercial approval, encode that as a distinct, explicit profile; never silently omit the gate. Confirm GitHub Environment protection and required approvals live. Add workflow-level tests for allowed and blocked profiles.

**Priority:** P1 release-control gap.

#### P2 — CodeQL analysis is manual-only

**Evidence:** `.github/workflows/codeql.yml` has only `workflow_dispatch`; it has no push, pull_request or schedule trigger.

**Risk:** Static security analysis does not run continuously and may be stale.

**Required closure:** Enable CodeQL on appropriate push/PR/default-branch schedule events after validating repository permissions and alert ownership.

**Priority:** P2.

#### P2 — Workspace test and environment onboarding parity is uneven

**Evidence:** `apps/community-backend` has no package test script despite test files. Shared UI has test files but no package test script. Environment examples exist for Admin, Advertising, Artisan, Backend and Customer/Reels, but not for unified AMAL, Core or Community. Some workspace Vite configs and route components are compressed into one-line declarations, increasing review friction without reducing runtime complexity.

**Required closure:** Add minimal test and environment documentation parity only where needed; avoid introducing generic wrappers. Reformat compressed code when a file is next touched or when it obscures security-sensitive behavior.

**Priority:** P2.

### Corrections to earlier findings

- Duplicate migration prefixes 0020, 0021 and 0047 are a naming/order clarity concern, not proof of migration failure. The 0020 Reel file is a documented no-op; other same-prefix migrations are distinct. Do not rename or reorder applied migrations.
- Earlier regex matches for `any` in `auth.guard.ts` and `admin-accounts.routes.ts` were false positives caused by string literals such as `accounts:read:any`; no unsafe TypeScript `any` type was confirmed in those matches.
- Console/error logging matches were not treated as vulnerabilities without evidence of secret or personal-data leakage. Several log calls deliberately record only error class; `shared/logging` has sensitive-key redaction.
- The auth Origin/CSRF issue is now classified as a contract inconsistency (P1), not a proven P0 exploit, because ADR-018 narrows the explicit endpoint requirement relative to the threat-model document.

### Fresh verification evidence

GitHub Actions run **53130681484** for exact commit `911f30d1082e250fb24d29008f27066badf55009` completed successfully. Its staging-preview workflow ran, in order, `pnpm typecheck`, `pnpm lint`, `pnpm validate:arch`, `pnpm test`, Playwright browser installation, `pnpm test:e2e`, `pnpm build`, unified build verification, bundle-budget verification, and PWA build verification. It then deployed the staging unified Pages preview and verified the unified routes, Google nonce proxy, and legacy redirects.

This is valid evidence that those commands passed on this exact feature-branch commit. It does not establish PR required-check protection, production deployment safety, live restore-drill success, full manual review, or enterprise certification.


## 2F. Decision records and password-credential review — 2027-01-01

### P1 — Password hashing implementation diverges from ADR-001 and cannot verify hashes after iteration changes

**Evidence**
- ADR-001 specifies PBKDF2-HMAC-SHA-256 with 600,000 iterations and says any benchmark-driven reduction must revise the ADR.
- `apps/backend/src/modules/accounts/services/crypto.ts` lines 5–7 and 49–60 instead use 100,000 PBKDF2 iterations and a separate HMAC-SHA-256 pepper prehash.
- Lines 64–68 require `iterations === PASSWORD_ITERATIONS`; a hash with a different iteration count is rejected before derivation.
- `passwordNeedsRehash` lines 187–190 reports a different iteration count as needing rehash, but `AccountsService.login` can call it only after `verifyPassword` succeeds. Therefore an older hash with a different iteration count cannot reach the rehash path.
- The current Production `user_credentials` table contains one credential, using `pbkdf2-sha256-peppered` with 100,000 iterations. No credential hash or password value was read.

**Risk:** The actual security/performance decision is not documented by ADR-001, and future parameter upgrades or old 600,000-iteration credentials cannot be migrated through successful login. Pepper rotation also has no stored key version or dual-verification path; changing `AUTH_PEPPER` would invalidate all existing hashes.

**Required closure:** Benchmark the current 100,000+pepper design on the actual Workers plan and document why it meets the CPU budget and security target. Supersede ADR-001 with the measured parameter/pepper contract. Define a bounded parser for supported historical formats and a safe pepper-key version/rotation plan before increasing iterations or rotating secrets. Do not raise the iteration count blindly.

**Priority:** P1 security and credential lifecycle.

### P2 — Accepted ADRs and module documents are inconsistent with current live state

- ADR-006 still states R2 is deferred and no bucket/object binding exists; ADR-011 supersedes ADR-005 and selects R2. Update ADR-006's status/scope rather than leaving two competing decisions.
- ADR-011 says no production deployment or migration is authorized by that implementation branch. Production has the R2 bucket binding and the ledger contains `0047_r2_media_assets.sql`; confirm the separate approval record or document the deviation.
- ADR-014 says staging Sandbox API key/webhook secret/price IDs must be configured before checkout is enabled, and production Live activation requires separate explicit approval. Live Production configuration is present while Staging is missing the Sandbox secrets/IDs; see P0 Paddle finding.
- ADR-010 says migration `0028_social_auth_rate_limits.sql` remains unapplied to Production. Production's migration ledger confirms it is applied.
- ADR-008 says Reels requires a session, while the product decision and Reels module implementation expose public feed/detail reads without login. Update the access table to distinguish public viewing from authenticated interactions/publishing.
- Organizations `module.md` says OIDC provider metadata does not implement a login flow, but `organizations-oidc-auth.routes.ts` and `oidc.service.ts` implement start/callback and identity linking. The provider remains disabled by default; document the implemented but opt-in flow.
- Reels `module.md` contains contradictory sections: R2 upload/playback implemented and bucket bound, but later says no provider/upload lifecycle is implemented and no production resource was deployed. Reconcile status against the exact production configuration and migrations.
- ADR-001's 600,000 iteration decision conflicts with the actual 100,000 peppered implementation; see P1 finding above.

**Priority:** P2 decision/documentation integrity, with the production approval discrepancies elevated under their corresponding P0/P1 findings.

### Audit execution constraint

Constitution v6.22 §14.2–14.3 explicitly says this source-quality audit phase is read-only, tests are written/reviewed but not executed, and no CI/build/typecheck/lint is to be run during this task. No test command or manual workflow dispatch was executed by this audit. A push to `ui-launcher` automatically triggered the repository's existing staging-preview workflow (run `53133811443` on commit `d581ea70...`), which completed successfully and deployed Staging; this was an automatic workflow side effect, not a manual test invocation. After discovering the Constitution restriction, no further workflow was manually initiated. The latest documentation-only commit is not covered by that run; application source did not change between the run and the documentation-only updates.

## 3. Security observations that are positive

- Access tokens use HS256 verification with explicit algorithm/type checks, expiry and session identifiers.
- Authenticated requests re-check active account state, active session and current roles from D1, so suspended accounts/role changes are not trusted solely from stale JWT claims.
- Refresh tokens are opaque and stored as hashes; session revocation is checked.
- Firebase token validation checks signature, issuer, audience, subject/user ID, verified email, expiry and auth time; account disabled/revocation state is queried.
- Social authentication has nonce consumption and IP-scoped request buckets.
- OIDC validates issuer, audience, authorized party, nonce, signature, key algorithm and time claims; outbound requests use HTTPS, reject redirects and apply timeouts.
- Organization membership is checked against the authenticated user and active organization state.
- SQL uses parameter binding in the inspected critical paths.
- Security headers, request IDs, input validation helpers, rate-limit tables, audit events and idempotency helpers exist.

These controls reduce risk but do not close the P0/P1 findings above. The audit has not performed a penetration test or a complete route-by-route authorization proof.

## 4. Contradictions and source-of-truth cleanup

1. Root README deployment topology conflicts with Constitution's unified SPA direction.
2. Historical handoff notes refer to main-only work and holds that are not the current approved execution contract; the live branch/commit and current explicit approval take precedence.
3. Current source includes 16 backend modules; the product target includes an additional planned Jobs domain. Status documents must distinguish target from implementation.
4. The security design document describes a complete Origin/CSRF contract that the inspected cookie-issuing routes do not yet implement.
5. Old operations/release notes include dated environment facts. They must be refreshed before any release and must not be copied forward as live state.

## 5. Phase 0 coverage and remaining line-by-line work

**Completed in this pass**
- Exact recursive tree inventory at the stated commit.
- Root manifests, workspace map, TypeScript base and key project references.
- Constitution, README, AI work protocol, UI architecture and API conventions.
- Backend module inventory and critical auth/session/crypto/Firebase/OIDC/organization access paths.
- HTTP security headers, CORS and validation helper.
- Backend module boundary and architecture validator.
- CI, unified deploy, backup and restore-drill workflow review.
- Wrangler environment bindings and D1 migration inventory.
- Migration validation script and duplicate numeric-prefix inventory.
- Existing source/security/operations/maintainability audit reconciliation.

**Still required before marking Phase 0 complete**
- Full-file review of every remaining production TypeScript/TSX/JavaScript/CSS file, all 52 SQL migrations, all test files and all GitHub workflows.
- Route-by-route authorization/ownership matrix across all modules.
- Complete import graph and frontend workspace/CSS runtime graph.
- Full dependency/license and media/font/asset rights inventory.
- Current live staging/production configuration, migration ledger, secrets-presence metadata and Pages/Worker parity evidence (read-only, with credentials never displayed).
- Review of all E2E journeys and negative security cases.
- Reproducible command/test execution on the exact baseline or a dedicated audit checkout.

No file should be deleted or rewritten as a result of this partial coverage. The findings above are actionable audit results, not a claim that every source line has been inspected.

## 6. Ordered remediation gates

1. P0 Auth Origin/CSRF coverage and negative security tests.
2. P0 PR-triggered CI and verified required-check branch rules.
3. P0 production operations/schema-drift/backup/alert evidence before release.
4. P1 complete migration validation and import-boundary enforcement.
5. P1 documentation/governance and workspace ownership.
6. P1 Firebase bounded network calls and auth reliability.
7. P2 test/coverage parity, duplication disposition, branding and commercial handoff.
8. Final independent review, regression suite, staging acceptance and signed release evidence.

## 7. Audit boundary

This audit did not change application source, SQL migrations, D1 data, secrets, GitHub rulesets, Cloudflare configuration, paid services, or Production. No security or enterprise-readiness certification is issued.


## 2C. Additional validation findings — 2027-01-01

### P1 — Architecture validation has no explicit public-route allowlist

Evidence: `scripts/validate-architecture.ts` lines 115–132 checks guard order only when at least one auth, role, or permission middleware is present. A route with none of these guards is treated as public and passes without comparison to an approved public-route inventory.

Risk: Removing all guards from a sensitive route can make it appear public to the validator instead of failing CI.

Closure: Maintain a reviewed allowlist of intentionally public method/path pairs. Fail validation when a route has no guard and is not allowlisted. Add fixtures for accidental unguarded private routes.

Priority: P1.

### P1 — Frontend architecture validator checks legacy Core instead of the canonical unified shell

Evidence: `scripts/validate-architecture-frontend.ts` line 244 reads `apps/core/src/UnifiedWorkspace.tsx`; lines 245–247 check its error/retry boundary. The canonical production shell is `apps/amal/src/UnifiedWorkspace.tsx`. The thin-entry-point list also measures `apps/core/src/OrganizationWorkspace.tsx` at line 204 rather than the canonical unified workspace file.

Risk: CI may pass while the actual unified shell loses its retry/error-boundary behavior or the canonical organization workspace grows beyond its intended budget.

Closure: Point the checks at `apps/amal`; keep separate legacy checks only where legacy behavior is supported. Add a regression fixture that removes the unified boundary and must fail validation.

Priority: P1.

### P1 — JSON and webhook bodies have no explicit application-level size limit

Evidence: `apps/backend/src/http.ts` lines 93–101 calls `c.req.json()` in `validateInput` without a content-length or streaming byte limit. `apps/backend/src/index.ts` registers no global body-limit middleware. `apps/backend/src/modules/billing/paddle-webhook.routes.ts` lines 124–137 reads the full raw body before parsing and verifying the signature. Community JSON routes also parse request bodies directly.

Risk: Oversized unauthenticated requests can consume Worker memory and CPU before schema/signature rejection.

Closure: Add a small configurable JSON limit, a separate webhook limit, and a bounded streaming media limit. Reject oversized declared and chunked bodies before full buffering; test boundaries.

Priority: P1 availability/security hardening.

### P1 — Community mutation endpoints have no visible application rate limits

Evidence: `apps/community-backend/src/index.ts` installs request ID, CORS and security headers, then authentication, but no rate-limit middleware. `community.routes.ts` accepts post, comment, like and report mutations without D1/Worker rate-limit checks. No community rate-limit table appears in its migration inventory. Edge/WAF rules are not verified.

Risk: Authenticated automation can generate high-volume writes and notifications.

Closure: Add per-account and per-IP limits to high-write routes with bounded storage and 429 responses; verify edge rules separately.

Priority: P1.

### P1 — Production observability is not declared in Wrangler configuration

Evidence: `apps/backend/wrangler.toml` configures observability for staging and loadtest but has no `[env.production.observability]` block. `apps/community-backend/wrangler.toml` likewise configures staging but not production. This is a source-config finding; dashboard overrides have not been inspected.

Risk: The source of truth does not guarantee production logs, traces, issue capture, retention or sampling.

Closure: Inspect live settings read-only, choose privacy-safe sampling/redaction/retention, declare intended configuration in Wrangler and test alert delivery/ownership.

Priority: P1 before commercial release.

### P2 — Community media URLs accept arbitrary HTTPS hosts

Evidence: `apps/community-backend/src/community.routes.ts` postSchema accepts any HTTPS URL (up to four) without an asset-host allowlist or owned-upload check.

Risk: Embedded third-party media can track viewers, disappear or change outside AMAL moderation and retention controls.

Closure: Decide whether Community supports external media links or only AMAL-owned assets; document and enforce the selected policy.

Priority: P2.

### P2 — Repository license and asset provenance are not explicit

Evidence: The repository root has no `LICENSE` file. Root `public/artisans/` contains image/video assets without an adjacent provenance/license manifest. Dependency license inventory remains incomplete.

Risk: Ownership and reuse permissions for code, images, video, fonts and third-party assets are not evidenced for commercial transfer.

Closure: Confirm proprietary/open-source licensing, add the approved ownership notice, create an asset provenance register, and complete direct/transitive dependency license review.

Priority: P2 before sale or external handoff.



## 2D. Live production configuration and release-control verification — read-only — 2027-01-01

### P0 — Paddle Live checkout is configured in Production while its own activation checklist remains pending

**Read-only live evidence**
- The production Worker settings expose `APP_ENV=production`, `PADDLE_API_BASE_URL=https://api.paddle.com`, both Live price-ID variables, and present secret bindings for `PADDLE_API_KEY` and `PADDLE_WEBHOOK_SECRET`. Secret values were not requested or displayed.
- The production Worker has the `DB` binding and the billing route is registered unconditionally. `POST /api/v1/billing/checkout` accepts authenticated active artisans and calls the configured Paddle endpoint; there is no `PADDLE_ENABLED`/commercial-approval feature flag.
- The staging Worker has the Sandbox API base URL, but no API key, webhook secret, or Sandbox price IDs; checkout therefore fails closed in staging and cannot currently validate the integration end to end.
- Production D1 aggregate counts show zero subscriptions, zero checkout requests, zero webhook events and zero quarantined events. No checkout or transaction was initiated during this audit.
- `docs/paddle-billing-integration.md` lines 3 and 55–66 say production activation is pending explicit approval and require Sandbox validation before a controlled Live checkout. ADR-014 lines 21 and 28 also require explicit production approval.

**Risk:** Live credentials and price IDs are present in Production and the API route is enabled, despite documentation saying production activation has not been approved. An authenticated artisan could attempt a real Live checkout without the documented staging acceptance sequence.

**Required closure:** Do not initiate a Live checkout. Verify whether an explicit production approval exists outside this repository. If not, the owner must decide whether to disable the route/configuration safely or formally approve the release sequence. First configure and validate Sandbox in Staging, then require an explicit release approval and controlled Live smoke test. Do not delete or rotate secrets during this read-only audit.

**Priority:** P0 financial-release control blocker.


### P1 — Staging uses the Production Firebase project and allows Production web origins

**Read-only live evidence**
- Production and Staging Worker settings both expose the same `FIREBASE_PROJECT_ID` and the same Google OAuth client ID. Secret API keys were not read.
- Staging `CORS_ALLOWED_ORIGINS` includes both the Production Pages origins and Staging Pages origins; Production's own allowlist contains the Production origins.
- Staging and Production D1 are distinct database IDs, which is a positive isolation control.
- Staging D1 also contains the same 310 directory accounts, 310 profiles and 16 portfolio items as Production; this is not a synthetic-only staging dataset.

**Risk:** Staging sign-ins verify against the Production Firebase identity project, and Production browser origins are permitted to call the Staging Worker. This can mix real identities and test activity across environments and contradicts the principle that Staging should be isolated/minimized.

**Required closure:** Decide explicitly whether Firebase identity is intentionally shared. Prefer a separate Firebase project and OAuth client for Staging with synthetic test identities. Restrict Staging CORS to Staging origins only. Replace copied personal directory data in Staging with minimized/synthetic fixtures only after the owner approves a safe data-handling plan. Do not change Firebase projects, CORS or D1 data during this audit.

**Priority:** P1 environment isolation and privacy.


### P1 — R2 upload capability is active in Production despite the provider-neutral contract saying no provider/upload endpoint is enabled

**Evidence**
- Cloudflare lists an R2 bucket named `amalmedia`, created 2026-12-29. Production and Staging Worker settings both bind `MEDIA_BUCKET` to that bucket.
- `apps/backend/src/modules/reels/r2.routes.ts` registers upload, status, delete, poster and public media routes. Upload fails closed only when the bucket binding is absent; the Production binding is present. Object keys include an `APP_ENV` prefix, which is a useful logical namespace between Staging and Production.
- Production D1 currently has zero rows in `r2_media_assets`, `media_assets`, `reels` and `reels_feed`; no media upload was performed in this audit.
- `docs/architecture/provider-neutral-media-contract.md` lines 3 and 40–49 says no provider is selected, no upload endpoint is enabled, and a bucket may be created only after explicit approval. README and the Constitution also describe R2/media activation as deferred.

**Risk:** The source and deployed configuration make R2 uploads available even though the approved media contract says activation is pending. Staging and Production share one physical bucket; environment-prefixed object keys reduce accidental cross-environment access, but do not provide separate billing or bucket-level isolation.

**Required closure:** Confirm explicit owner cost approval and the intended environment model. If R2 remains deferred, close the upload capability through a safe source/config gate before public use. If approved, provision separate Staging and Production buckets or document the prefix-isolation decision and shared billing risk, then verify private delivery, quotas, lifecycle cleanup and usage alerts. No bucket or secret was changed.

**Priority:** P1 provider activation and environment-isolation gap.

### P1 — Production Worker observability is disabled/unconfigured while Staging observability is enabled

**Live evidence**
- Cloudflare Worker settings for Production `amal-backend` and `amal-community-backend` contain no `observability` object, `logpush=false`, and empty `tail_consumers`.
- Staging `amal-backend-staging` has observability enabled: logs, traces and issues, persisted logs/traces, query-string redaction, and 5% sampling.
- The corresponding production Wrangler configurations also omit `[env.production.observability]`.
- No secret values or log contents were accessed.

**Risk:** Production lacks the same configured logs/traces/issues evidence available in Staging, weakening incident diagnosis and release assurance.

**Required closure:** Enable privacy-safe production observability only after confirming retention/cost and PII redaction, set a modest sampling rate, configure an approved alert destination and assign an on-call owner. Keep invocation logs disabled unless a reviewed need exists.

**Priority:** P1 operational readiness.

### P1 — Required Cloudflare Edge rate limiting is not configured in the connected account

**Live evidence**
- Cloudflare account zone listing returns zero zones.
- Account ruleset listing contains only the Cloudflare Managed Free Ruleset; no custom account ruleset is present.
- Production and Staging Worker settings contain no Worker Rate Limiting binding.
- The Constitution §5.3 requires Edge Rate Limiting in addition to D1 throttling; the Project State document already records this as unverified.

**Risk:** The mandatory Edge layer protecting IP/phone before Worker execution is absent. D1 application limits remain useful defense in depth but are not equivalent.

**Required closure:** Since there is no connected DNS zone, choose an approved supported protection path for Pages.dev/Workers (for example Worker rate-limit binding or an owned zone with rate-limit rules), then test thresholds and fail behavior. Do not create a paid zone/service without approval.

**Priority:** P1 abuse prevention.

### P1 — Main branch has no branch protection or repository rulesets

**Live evidence:** GitHub reports `main.protected=false`; the repository rulesets endpoint returns an empty list. The primary `ci.yml` has no `pull_request` trigger. A feature-branch staging workflow did successfully run the full test/build checks on an exact push, but it does not establish PR required-check protection.

**Owner constraint:** The user has explicitly deferred enabling protection on `main` until the current work is finished. This audit does not change that setting.

**Required closure:** Keep this unchanged during the current task. Before independent team delivery, add PR validation and required checks, configure branch protection/rulesets and verify them live after the owner authorizes it.

**Priority:** P1 team-governance gate, intentionally deferred.

### P2 — Source-of-truth and state documents contain superseded implementation claims

- Constitution v6.22 section 7 labels its 23-Dec inventory as historical (six frontends/13 backend modules), while the current tree has ten app workspaces and 16 backend modules. Refresh the inventory while preserving planned Jobs as unimplemented.
- README still describes independently built/deployed frontends and lists old production URLs as independent surfaces, conflicting with Constitution v6.22's single unified SPA on `amal-core.pages.dev`.
- `docs/operations/PROJECT_STATE.md` still says migration 0036 was not applied to Production (lines 694–697), says media upload endpoints are not enabled (lines 697/704), and says automated Staging validation is pending (lines 767–775). Live D1 and Worker evidence supersedes those statements.
- The same Project State file contains a historical note that Constitution §5.2 prohibits cookies (lines 755 and 764); Constitution v6.22 now explicitly specifies first-party refresh cookies. Remove/supersede that stale conflict note.
- Stage 2 security design's custom CSRF header statement is superseded by Constitution v6.22 and ADR-018; see the P2 finding above.

**Required closure:** Reconcile current-state documents against exact source and provider evidence; mark historical snapshots as superseded and update the top-level canonical summary. Do not erase historical evidence.




## 2E. Staging/Production identity and data isolation — read-only evidence

- Cloudflare Worker settings show the same Firebase project ID and Google OAuth client ID in Staging and Production. Staging's `CORS_ALLOWED_ORIGINS` includes both production and staging Pages origins. Production and Staging D1 database IDs are separate.
- Staging D1 contains the same 310 directory accounts, 310 profiles and 16 portfolio items found in Production. This is not synthetic/minimized staging data.
- These facts create a P1 environment-isolation/privacy gap. Decide whether Firebase identity sharing is intentional; prefer a separate staging Firebase project/client and synthetic test accounts. Restrict Staging CORS to Staging origins. Do not change external identity settings or copy/delete records during audit.
- The R2 bucket is physically shared by Staging and Production, but the inspected upload code prefixes object keys with `APP_ENV`; this is a logical namespace mitigation, not separate billing/bucket isolation.
- No user identities, names, emails or phone values were queried or emitted; only aggregate counts and configuration names were inspected.



## 2G. Marketplace ownership, moderation, advertising and tenant-boundary review — 2027-01-01

### P1 — Public artisan search does not filter suspended/inactive accounts

**Evidence:** `apps/backend/src/modules/artisans/artisans.routes.ts` lines 22–29 queries `artisan_profiles` joined to active offerings and checks profile approval/availability, but does not join `users` or require `users.status='active'`. The public profile detail route does check account status. Admin account suspension in `accounts.repository.admin.ts` updates only `users.status`, not the artisan profile or offerings.

**Impact:** A suspended artisan with an approved/available profile and active offering can remain in public search results, while their detail route returns 404. A removed artisan role can also leave a public profile unless the profile is separately archived.

**Live status:** A read-only Production aggregate query found zero currently suspended public artisans. This is a latent code-path defect, not a claim that a suspended profile is currently exposed.

**Closure:** Make public search and detail share one eligibility predicate that includes active account, active artisan role, approved profile and active offering. On suspension/role removal, either atomically unpublish profile/reels or have public queries enforce account state. Add regression tests.

**Priority:** P1 moderation correctness.

### P1 — Public Reels feed does not re-check publisher account status

**Evidence:** `apps/backend/src/modules/reels/repositories/reels.repository.core.ts` `getFeed` and `getPublic` filter Reel publication/distribution/active state and feed dates, but do not join `users` or the artisan profile/role state. Admin account suspension changes `users.status` only. The public watch-session route relies on `getPublic`.

**Impact:** If a publisher is suspended after publication, their Reel can remain publicly visible and continue collecting watch analytics. This is separate from public viewing without login, which is an intentional product requirement.

**Live status:** Production currently has zero published active Reels; no current Reel was affected.

**Closure:** Add a publisher-eligibility predicate for public feed/detail/media/watch paths. Preserve anonymous viewing for eligible published Reels. Add tests for suspended artisan/admin publishers and role removal.

**Priority:** P1 moderation correctness.

### P1 — Admin direct Reel publishing bypasses publication audit

**Evidence:** `reels-publishing.routes.ts` lines 20–22 directly publishes an administrator draft via `transitionPublication(draft.id, 'draft', 'published', actorId)`. `reels.repository.core.ts` only writes `reel_publication_audit` when the previous state is `pending_review` and the next state is published/rejected. Its comment explicitly excludes direct administrator publishing from review audit.

**Risk:** Admin-created Reels can be published without a durable actor/action record, even though admin publishing is a required product capability.

**Closure:** Record every admin publish, schedule, pause, unpublish and delete action with actor, previous/new state, reason, request ID and timestamp. Keep moderation-review records distinct from direct admin publishing.

**Priority:** P1 auditability.

### P1 — Advertising campaign deletion is hard and unaudited; paid activation is not enforced

**Evidence**
- `advertising-admin.routes.ts` DELETE `/admin/campaigns/:id` directly deletes a campaign without status restriction, soft-delete, reason, audit event or outbox event.
- `AdvertisingService.createAdminCampaign` inserts approved campaign/creative rows but does not add an admin audit event.
- Campaign creation schema accepts `budgetMinor=0`; campaigns can be reviewed and activated without a billing/checkout or payment-confirmation state.
- The advertising module documents no billing/payment integration. The user-approved commercial direction records a weekly DZD advertising price, but no matching price/term/payment enforcement is present in the inspected campaign schema/routes.

**Risk:** Active campaign history and event/creative relationships may be permanently removed; admin publishing actions are not fully traceable; campaign activation can be free even where the business model expects paid promotion.

**Closure:** Replace hard delete with audited pause/archive/retention policy; record admin campaign creation and activation; add a payment/entitlement contract before paid campaigns are enabled. Keep manual/admin-sponsored campaigns as a separately identified no-charge class if intended.

**Priority:** P1 commercial controls and audit trail.

### P1 — Community moderation lacks an audit trail and account-suspension propagation

**Evidence**
- `community-admin.routes.ts` directly updates report/post/comment status based on role checks, without an admin action log, moderation reason, request ID, or audit record.
- Community posts/comments are stored in a separate D1 database without a user foreign key or account-status snapshot invalidation. Feed queries filter only `community_posts.status='published'`, not the current status of the author in the Accounts service.
- Main account suspension does not publish a Community moderation action or automatically hide the user's existing posts/comments.

**Risk:** Moderation decisions cannot be reconstructed reliably, and content from an account later suspended in AMAL may remain visible in Community.

**Closure:** Add a small Community moderation audit table and require a reason for hide/delete/restore; define whether account suspension hides existing content or leaves it published, then implement that policy consistently. Keep account verification via the main Accounts service.

**Priority:** P1 governance and moderation.

### P1 — End-to-end tenant isolation is not implemented across marketplace modules

**Evidence:** `apps/backend/src/modules/organizations/module.md` explicitly says existing marketplace modules are not fully tenant-scoped and that the presence of Organizations does not establish end-to-end multi-tenancy. Current marketplace tables/queries for requests, quotes, services, messaging, catalog and reviews are user/artisan scoped, not consistently scoped by `organization_id`.

**Risk:** Do not sell or describe the current product as a multi-tenant B2B marketplace with organization-level data isolation. Organization workspace features exist, but business records remain primarily individual-account scoped.

**Closure:** Decide whether organizations are only a team workspace or a true tenant boundary. If true tenancy is required, define tenancy ownership per domain/table and migrate queries/contracts with cross-tenant negative tests before claiming enterprise multi-tenancy.

**Priority:** P1 if multi-tenant enterprise sales are in scope; otherwise clearly document the current single-marketplace/user-scoped model.

### P1 — Reels media processing/scanning and retention lifecycle remain incomplete

**Evidence:** The R2 upload route validates MP4 container signatures and size, then stores the uploaded object. The Reels module document states that a trusted processing worker, media scanning/transcoding, deletion/retention automation and full lifecycle monitoring remain outstanding. No media scanning or transcoding implementation was found in the inspected source tree.

**Risk:** Untrusted media is delivered after moderation without a controlled transcode/scan pipeline; abandoned uploads can remain in storage, and deletion/retention behavior is not fully automated.

**Closure:** Before broad public uploads, add a trusted processing state machine, safe media inspection/transcoding, publication only after processing success, orphan cleanup and retention/deletion tests. If the MVP intentionally accepts browser-compatible MP4 directly, document the reduced threat model and restrict uploads/visibility accordingly.

**Priority:** P1 before broad public upload activation.

### P2 — Request details expose optional precise customer coordinates to every artisan

**Evidence:** `requestCreateSchema` accepts latitude/longitude. `GET /api/v1/requests/:id` returns both values to any authenticated artisan when request status is open/quoted; the `/open` list itself returns only commune. The current Customer form collects commune only, not coordinates.

**Live status:** Production currently has zero requests with non-null coordinates; no current customer coordinate was exposed in the read-only query.

**Closure:** Do not return precise coordinates to all artisans. Keep commune-level discovery; reveal exact location only after an explicit customer-controlled acceptance/assignment step. Add tests for open, quoted, accepted and owner access.

**Priority:** P2 privacy-by-design.

### P2 — Public portfolio comments include stable commenter account IDs

**Evidence:** `portfolio.routes.ts` public comments query selects `c.user_id` and returns the entire comment object with display name. The stable account ID is not needed to display the comment.

**Closure:** Return only public display fields and omit internal account identifiers unless a documented feature requires them.

**Priority:** P2 data minimization.

### P2 — Quote acceptance leaves competing pending quotes open

**Evidence:** `quotes.decision.routes.ts` accepts one pending quote and moves the request to accepted, but does not transition the other pending quotes for the same request to rejected/closed or notify their authors.

**Risk:** Customer and artisans may see stale pending offers after a service has already been accepted.

**Closure:** In the same D1 batch, close the competing quotes and publish the appropriate notifications/events; test concurrent accept decisions and exactly-one service order.

**Priority:** P2 workflow consistency.


### P1 — Pages preview deployments can route API writes to Production

**Evidence:** The Pages Functions proxy in each of the eight app workspaces (admin, advertising, amal, artisan, community, core, customer, and reels) chooses Staging only when the incoming hostname starts with the literal prefix `staging.`; every other hostname is sent to the Production Worker. The Core/AMAL proxy applies the same hostname test to both the main API and the Community API. This is an exact source-level routing rule, not a live request test.

**Risk:** A branch/preview hostname such as `ui-launcher.amal-core.pages.dev` does not begin with `staging.` and therefore targets Production, even when the preview was created to validate Staging work. Any preview UI action that writes through `/api/*` can consequently mutate Production data or call production integrations. The current `staging.amal-core.pages.dev` alias does match the Staging branch, but that does not protect other Pages preview hostnames.

**Required closure:** Replace hostname-prefix inference with an explicit, fail-closed environment mapping for the canonical Production hostname and approved Staging hostname(s). For unknown/preview hostnames, do not silently select Production: either route to Staging by an explicit Pages deployment binding/environment variable or reject API proxy requests. Apply the same policy to the Community proxy and add tests covering production, staging, branch-preview, custom-domain, and unknown hostnames. Do not change any Pages or Worker routing during this read-only phase.

**Priority:** P1 — environment isolation and production data safety.
