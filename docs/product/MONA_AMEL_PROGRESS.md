# Mona → Amel Implementation Progress

**Target:** `gmailkettaf-hue/Amel`
**Source of truth:** `MONA_SPEC_INTEGRATION.md`, authentication ADR-010 as amended by ADR-013, and `MONA_AMEL_REQUIREMENTS_MATRIX.md`.
**Execution rule:** implement one feature at a time in specification order; preserve existing Amel capabilities and explicit release gates.

## Global rules

- Preserve every existing Amel capability.
- Add only missing behavior; do not create duplicate modules, APIs, tables, or UI features.
- Record owning frontend, backend module, API, schema/migration, tests, verification, and commit for each feature.
- Do not deploy, mutate production D1, run production migrations, or activate paid services without explicit approval.
- Where the product owner has superseded an imported Mona requirement, the latest explicit product decision and accepted ADR take precedence; retain the original requirement as history and record the resolution.

## Progress

| Sequence | Requirement | Status | Evidence / next action |
|---:|---|---|---|
| 0 | Establish additive integration documents and conflict matrix | DONE | PR #39 merged into main; merge commit `0f2fdf23d6f507fd7802115f69068ea1d4b390e7`. |
| 1 | Public registration/login | IMPLEMENTED / PROVIDER VALIDATION OPEN | Google and Facebook are the only public providers under ADR-010. Backend verification, nonce challenge, provider identity storage, and UI controls are in source and merged. Phone is optional; no password, phone OTP, or SMS. Google production configuration exists; real sign-in still requires user journey validation. Facebook App ID/secret and Live-mode setup remain outstanding. |
| 2 | Stable internal user identity and one artisan profile per account | PARTIAL / VERIFY | Social identities use immutable provider subject; verify one-profile uniqueness against current schema and tests before adding anything. |
| 3 | Customer profile, privacy, favorites, follows and activity history | PARTIAL | Customer profile/preferences and addresses exist; Reels follows exist. Favorites are a separate relationship and must not be conflated with follows. |
| 4 | Artisan profile fields, portfolio limit (15), public/private fields, profile approval workflow | PARTIAL / MEDIA BLOCKED | Artisan profile and offerings exist. Portfolio uploads depend on the approved media-lifecycle decision. |
| 5 | Artisan profile deletion and dependent-content consistency | NOT STARTED / POLICY REQUIRED | Audit FK/cascade behavior and agree retention/deletion policy before changing deletion. |
| 6 | Artisan discovery: name, profession, wilaya, municipality, distance; optional customer GPS | PARTIAL / DISTANCE DEFERRED | Existing manual discovery remains. Distance ranking/geocoding is deferred by ADR-004; do not add a paid maps provider without approval. |
| 7 | Reels publishing limits and publisher rules | PARTIAL / MEDIA BLOCKED | Review current publisher rules and quotas; real uploads remain disabled until a media decision and cost approval. |
| 8 | Full-screen Reels viewing and feed behavior | PARTIAL | Feed, loading/error/retry and empty states exist; verify full-screen viewing against the accepted UI requirement. |
| 9 | Reels/photo likes, comments, deletion ownership and duplicate-comment rule | PARTIAL | Reels interactions exist; photo interactions and policy-specific deletion behavior remain open. |
| 10 | Separate follow and favorite relationships | PARTIAL | Reels follows exist; implement favorites independently after its API/data contract is defined. |
| 11 | Home composition and role-aware navigation | PARTIAL | Core and role-specific apps exist; reconcile remaining home composition and navigation requirements without moving business logic into Core. |
| 12 | In-app and email notifications | PARTIAL / EMAIL PROVIDER GATE | Durable in-app notifications exist. Email delivery requires a separate provider-neutral design and approval; do not claim email delivery. |
| 13 | Sponsored content and home advertising controls | PARTIAL | Advertising campaigns, creatives, review and inventory exist; asset storage and paid delivery remain deferred. |
| 14 | Direct messaging: one conversation per pair, text + images, per-user hide/restore | PARTIAL | Request-linked conversations remain; direct customer-to-artisan text threads now use one unique pair-wide conversation and retain per-user hide/restore. Image attachments remain deferred. |
| 15 | Content reports and pre-publication moderation | PARTIAL | Reels reports and Admin moderation exist; automated pre-publication checks and full content lifecycle need separate acceptance. |
| 16 | Admin management, permissions, statistics and deleted-content audit | PARTIAL | Admin account management, moderation, metrics and audit surfaces exist; verify each sensitive action's permission/audit acceptance. |
| 17 | Private support complaints with image, status, replies and history | NOT STARTED / DOMAIN REQUIRED | Define support case semantics separately from public-content moderation. |
| 18 | Account settings, deletion, profile visibility and theme | PARTIAL / POLICY REQUIRED | Map existing account/customer settings and define retention requirements before adding deletion behavior. |
| 19 | Arabic/English and navigation requirements | PARTIAL | Arabic RTL is present; verify complete English coverage and navigation parity. |
| 20 | Media limits, security, backup, performance, device compatibility and architecture validation | PARTIAL / MULTIPLE GATES | Automated CI is green on PR #45; production parity, real-provider journeys, device acceptance, media lifecycle and operational controls remain separate gates. |

## Authentication decision — authoritative

ADR-010 supersedes the imported Mona email/password wording:

- Google and Facebook are the only public registration and sign-in methods.
- Phone is optional.
- No password, SMS, phone OTP, email/password registration, or password-recovery flow is part of the public authentication contract.
- Provider identities are keyed by immutable provider subject; email alone must not auto-link accounts.
- Public roles are customer and artisan only. Admin privileges remain server-side.
- Do not implement the superseded email/password migration assessment.

## Current authentication evidence

- Backend social-auth implementation and UI controls are merged into `main`.
- Migrations `0025_social_auth.sql`, `0026_social_auth_nonces.sql`, and nullable-phone migration `0027_nullable_user_phone.sql` are in the migration history.
- Google client configuration is present; actual Google sign-in still requires a real user journey test.
- Facebook configuration is incomplete; do not expose a partially configured Facebook login as working.
- PR #45 CI run `51837029625` passed all jobs, including E2E and six-app PWA checks. Its API journeys use mocks and do not prove live OAuth.
- Production deployment, D1 mutation and secret changes remain separately approval-gated.

## Status vocabulary

- **NOT STARTED:** no implementation work.
- **IN PROGRESS:** code is being changed.
- **PARTIAL:** some behavior exists, but acceptance is incomplete.
- **IMPLEMENTED — NOT VERIFIED:** code exists but required runtime evidence is missing.
- **VERIFIED:** acceptance criteria and relevant tests pass.
- **BLOCKED:** a named technical or product prerequisite prevents safe implementation.
- **DEFERRED BY OWNER:** explicitly postponed by the product owner.
