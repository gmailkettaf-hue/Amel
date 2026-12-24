# Mona → Amel Implementation Progress

**Target:** `gmailkettaf-hue/Amel`
**Working branch:** `main` only. Do not create another branch.
**Source of truth:** `MONA_SPEC_INTEGRATION.md` and `MONA_AMEL_REQUIREMENTS_MATRIX.md`.
**Execution rule:** Implement one feature at a time in specification order. Finish code, tests, docs, and verification before starting the next feature.

## Global rules

- Preserve every existing Amel capability.
- Add Mona requirements; do not replace Amel behavior silently.
- No duplicate modules, APIs, tables, or UI features.
- Every feature must record owning frontend, backend module, API, schema/migration, tests, verification, and commit.
- Do not deploy, mutate production D1, run production migrations, or activate paid services without explicit approval.
- If a requirement conflicts with existing behavior, record it and resolve the minimum necessary design before coding that feature.
- Keep all work on `main`; do not create feature branches or pull requests unless the owner explicitly changes this rule.

## Progress

| Sequence | Mona requirement | Status | Evidence / next action |
|---:|---|---|---|
| 0 | Establish additive integration documents and conflict matrix | DONE | PR #39 merged into main; merge commit `0f2fdf23d6f507fd7802115f69068ea1d4b390e7`. |
| 1 | Registration/login: email + password, unique email, password recovery, no SMS in Mona flow | BLOCKED — design required | Current Amel registration requires phone + OTP; existing login supports email or phone for already registered accounts. Need a backward-compatible email-only account path without breaking existing phone/OTP users. Current `users.phone` appears mandatory and account/session code assumes phone; inspect all references and design the additive schema before changing auth. |
| 2 | Stable internal user identity and one artisan profile per account | NOT STARTED | Verify current PK/unique constraints and existing tests; implement only missing enforcement. |
| 3 | Customer profile, privacy, favorites, follows and activity history | NOT STARTED | Map Customer module and existing Reels follow behavior; keep favorites separate from follows. |
| 4 | Artisan profile fields, portfolio limit (15), public/private fields, profile approval workflow | NOT STARTED | Map Artisans schema/routes and Admin review; media upload depends on media-provider decision. |
| 5 | Artisan profile deletion and dependent-content consistency | NOT STARTED | Audit FK/cascade behavior and content ownership before changing deletion. |
| 6 | Artisan discovery: name, profession, wilaya, municipality, distance; optional customer GPS | NOT STARTED | Manual filters may be additive; distance calculation details are unresolved in Mona spec and Amel ADR-004. |
| 7 | Reels publishing limits and publisher rules | NOT STARTED | Verify one profile Reel and separate one-per-day Reels app quota; preserve Admin unlimited publishing. |
| 8 | Full-screen Reels viewing and feed behavior | NOT STARTED | Audit current Reels frontend and APIs. |
| 9 | Reels/photo likes, comments, deletion ownership and duplicate-comment rule | NOT STARTED | Verify existing Reels interactions and add photo interactions without duplicate models. |
| 10 | Separate follow and favorite relationships | NOT STARTED | Reuse follow if correct; add favorite independently. |
| 11 | Home composition and role-aware navigation | NOT STARTED | Map Core/Customer/Artisan app boundaries before UI changes. |
| 12 | In-app and email notifications | NOT STARTED | Preserve durable in-app notifications; email delivery requires provider-neutral design and approval before activation. |
| 13 | Sponsored content and home advertising controls | NOT STARTED | Extend Advertising without billing/wallet/payment or paid provider activation. |
| 14 | Direct messaging: one conversation per pair, text + images, per-user hide/restore | NOT STARTED | Preserve existing request-linked conversations; add pair-wide conversations additively. |
| 15 | Content reports and pre-publication moderation | NOT STARTED | Extend Admin moderation without conflating private support complaints. |
| 16 | Admin management, permissions, statistics and deleted-content audit | NOT STARTED | Audit existing Admin module before adding missing capabilities. |
| 17 | Private support complaints with image, status, replies and history | NOT STARTED | Define distinct support case semantics and ownership. |
| 18 | Account settings, deletion, profile visibility and theme | NOT STARTED | Map existing account/customer settings and retention requirements. |
| 19 | Arabic/English and navigation requirements | NOT STARTED | Audit localization and UI navigation. |
| 20 | Media limits, security, backup, performance, device compatibility and architecture validation | NOT STARTED | Separate implementation-ready requirements from unresolved technical values and provider choices. |

## Current active feature

**Sequence 1 — Email/password registration and login**

Do not start sequence 2 until sequence 1 is implemented and verified, or explicitly marked as deferred by the product owner.

### Acceptance criteria

- New Mona-flow accounts can register with email and password without SMS.
- Email is normalized and unique.
- Existing phone/OTP accounts continue to register/login and retain their sessions/identity.
- Existing email-or-phone login behavior remains compatible.
- No account can acquire duplicate identities or artisan profiles because of the new flow.
- Password recovery is secure, rate-limited, expiring, single-use, and does not reveal whether an email exists.
- No secrets or password reset tokens are logged or stored in plaintext.
- Tests cover duplicate email, invalid credentials, recovery expiry/replay, rate limits, and legacy phone/OTP compatibility.
- No production migrations or deployment are included without explicit approval.

## Status vocabulary

- **NOT STARTED:** no implementation work.
- **IN PROGRESS:** code is being changed.
- **BLOCKED:** a technical or product decision prevents safe implementation.
- **IMPLEMENTED — NOT VERIFIED:** code exists but tests/verification are incomplete.
- **VERIFIED:** acceptance criteria and relevant tests pass.
- **DEFERRED BY OWNER:** explicitly postponed by the product owner.
