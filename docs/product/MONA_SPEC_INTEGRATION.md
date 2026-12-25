# AMEL — Mona Product Specification Integration

**Status:** Additive product requirements; implementation baseline.
**Target repository:** `gmailkettaf-hue/Amel`
**Source of additional requirements:** User-approved Mona product decisions.
**Rule:** This document adds requirements to Amel. It does not replace Amel's existing product scope, architecture, APIs, or features.

## 1. Binding integration rules

1. Amel remains the product and repository being developed.
2. Mona is only the source of the additional product and UX requirements listed here.
3. Preserve all existing Amel capabilities. Do not delete or silently downgrade any existing feature because it is absent from Mona.
4. Reuse existing Amel applications, modules, APIs, schemas, and infrastructure wherever they already satisfy a requirement.
5. Add only missing behavior. Avoid duplicate apps, modules, routes, tables, and shared abstractions.
6. Do not import Mona's technical architecture automatically. Amel's current architecture remains authoritative unless a specific requirement cannot be met within it.
7. A material conflict between an existing Amel decision and a Mona requirement must be recorded here and presented to the product owner before choosing which behavior wins.
8. Do not provision or activate paid services, deploy production, mutate production D1, or run destructive migrations without explicit approval.
9. Evidence labels are mandatory: VERIFIED, IMPLEMENTED-NOT-VERIFIED, PLANNED, UNKNOWN, BLOCKED.

## 2. Mona requirements to add

### 2.1 Authentication and account identity

- Authentication is required before entering the authenticated platform experience.
- Support customer and artisan experiences. An artisan can use customer-facing discovery and interaction capabilities as well as artisan-owned account/profile functions.
- Registration and login use email address and password.
- Each email address may belong to only one account; enforce uniqueness in the database as well as the API.
- Password recovery, account-data editing, and logout are required account capabilities.
- Do not require SMS or phone verification for registration, login, or account recovery.
- Preserve existing Amel phone/OTP accounts and their existing access paths during the additive transition; do not force existing users to recreate accounts.
- One artisan profile per account identity. The account identity must remain stable when the user edits contact/profile data.
- Admin-only entry points must not be exposed to ordinary customers or artisans.

### 2.2 Language and location

- Arabic is the primary interface language; English is an additional language.
- Artisan discovery supports filtering by wilaya, municipality, and geographic distance.
- The artisan sets their location manually; GPS is not mandatory for artisans.
- Customer GPS may be offered only as an optional permission-based convenience.
- Display the artisan's service area/location on the artisan profile.
- Do not block discovery when GPS permission is denied; manual location selection remains available.

### 2.3 Navigation and home

- Provide a persistent bottom navigation bar in the signed-in product experience.
- Navigation destinations: Home, Search/Discover Artisans, Reels, Messages, Profile.
- Show the unread notification/message count where applicable.
- Adapt small navigation details to the signed-in role without duplicating the underlying account identity.
- The home experience includes administrator-managed advertising and a compact horizontal Reels section.
- Keep the existing Amel Core/app ownership boundaries. Implement presentation and navigation in the owning frontend; do not move business logic into Core.

### 2.4 Artisan profile and portfolio

- An artisan can create and delete their own professional profile.
- Admin can create and delete any artisan profile under authorized administrative controls.
- The profile exposes profile photo, first name, family name, verified contact phone, and service area.
- The artisan can edit their own profile photo, name, family name, phone, and portfolio.
- An artisan can publish up to 15 portfolio images and remove/replace their own images.
- An artisan can own at most one active Reel at a time; they may replace or delete their own Reel.
- A person/account must not create duplicate artisan profiles.
- On artisan profile deletion, apply the approved dependent-content deletion policy in section 2.7.

### 2.5 Reels

- Reels is a distinct product experience with full-screen vertical video viewing and vertical feed navigation.
- The home page may show a compact horizontal preview of Reels; opening a Reel enters the full-screen Reels experience.
- Artisan publishers can create, replace, and delete only their own Reel, subject to the one-Reel-per-artisan limit.
- Customers can like and comment on Reels.
- Admin can publish and delete Reels from the administrative source, delete comments, and control display duration and ordering/priority.
- Artisan and Admin are the approved Reel publishing sources.
- Preserve Amel's provider-neutral media boundary. Implement media contracts and product behavior without provisioning a paid provider or claiming that real upload/transcoding/playback is available until a provider is explicitly approved and configured.

### 2.6 Photos, likes, comments, and follows

- Customers can like and comment on artisan portfolio photos and Reels.
- Enforce ownership for artisan portfolio changes.
- Keep reactions and comments attached to their source content.
- Prevent duplicate reactions by the same user where the existing interaction model requires uniqueness.
- Support following artisans if not already implemented in Amel; inspect existing Reels follow behavior before adding a second follow model.

### 2.7 Messaging

- Private customer-to-artisan conversations.
- One conversation per customer/artisan pair.
- Messages support text and image attachments only. Video attachments are prohibited.
- Notify the recipient when a new message arrives.
- Deleting a message from one participant's view must not delete it from the other participant's view or physically delete the shared message.
- Hiding/deleting a conversation from one participant's list affects only that participant's list; it does not delete the other participant's conversation or message history.
- If a new message arrives after one participant hid the conversation, restore it to that participant's list automatically.
- On restoration, message read/unread state depends on whether the participant opens the conversation.
- Preserve account blocking, participant authorization, and existing messaging security checks.

### 2.8 Support and complaints

- Users can contact Admin for help or submit a complaint.
- A complaint can include an image attachment.
- Users can view complaint status and retain access to their previous complaint history.
- Admin can respond to complaints and change their processing status.
- Keep support cases distinct from public-content moderation reports, while reusing existing Admin moderation infrastructure only where the domain semantics genuinely match.

### 2.9 Advertising and Admin

- Admin controls the home advertising placements and their display duration.
- Admin can stop or remove an advertisement.
- Supported creative types: image, video, or link. Actual media availability remains subject to the approved media-provider boundary.
- Admin can configure per-user impression frequency limits.
- Admin dashboard provides statistics for customers, artisans, Reels, photos, comments, and sponsored advertisements.
- Admin manages users, artisan profiles, reports/complaints, advertisements, and moderator permissions.
- Content moderation includes automated pre-publication checks, user reporting, Admin review, temporary hiding during review, and an audit/history record for removed content including the reason.
- Preserve existing advertiser campaign ownership, approval, scheduling, and signed tracking contracts in Amel.

## 3. Required deletion and ownership semantics

- Artisans may modify only their own profile, portfolio images, and Reel.
- Admin actions must be permission-guarded and audited.
- Deleting an artisan profile triggers deletion/retention handling for that artisan's portfolio images, Reel, and comments associated with the deleted profile/content, as specified by the product's data-retention rules.
- Hiding a message or conversation from one participant is a per-user visibility operation, not a shared deletion.
- Do not physically erase shared conversation history when one participant hides it.
- Preserve audit records for administrative moderation and deletion reasons.

## 4. Existing Amel baseline: integration approach

The repository already contains six frontends: Core, Customer, Artisan, Reels, Advertising, and Admin. It also contains backend modules for Accounts, Admin, Advertising, Artisans, Catalog, Customers, Messaging, Notifications, Quotes, Reels, Requests, Reviews, and Services.

Use these existing ownership boundaries first:
- Accounts: identity, verified phone, roles, sessions, and account blocks.
- Artisans: artisan profile and portfolio ownership.
- Customers: customer preferences and addresses.
- Reels: Reel lifecycle, feed, likes, comments, follows, and reports.
- Messaging: conversations and messages.
- Notifications: durable in-app notifications.
- Advertising: campaigns, creatives, approval, inventory, schedules, and impression/click measurement.
- Admin: moderation, reports, case decisions, and audit.
- Core and the respective frontends: presentation/navigation only within their established responsibilities.

Do not create a new module merely because Mona names a feature differently. Add a new domain module only when the feature has independent ownership, persistence, and public API needs that do not belong to an existing module.

## 5. Conflict register — do not silently override

| ID | Existing Amel rule/evidence | Mona requirement | Required handling |
|---|---|---|---|
| CONFLICT-01 | Messaging module currently documents text-only messages. | Text and image attachments; no video. | Image support changes the existing contract. Design the additive change and migration, but do not apply a destructive or production migration. Preserve text-only compatibility until a safe extension is verified. |
| CONFLICT-02 | Amel Constitution defers media-provider integration; current Reels docs state upload/transcoding/storage/playback are release blockers. | Artisan/Admin Reels and image portfolio uploads; ads may include image/video. | Build provider-neutral domain contracts and UI states only where they do not claim live media. Provider selection/provisioning and real upload/playback remain blocked pending explicit approval. |
| CONFLICT-03 | Amel's Core is presentation/navigation only; each app has independent frontend lifecycle. | Persistent bottom navigation across signed-in experiences. | Implement navigation in the owning app/shared presentation package without moving business logic or mounting sibling apps inside Core. |
| CONFLICT-04 | Amel Advertising currently owns campaigns, creatives, review, scheduling, inventory, and tracking; pause/resume and frequency controls are documented as future extensions. | Admin pause/remove and per-user impression limits. | Extend the existing Advertising contract additively; preserve existing campaign/creative lifecycle and tracking-token rules. |
| CONFLICT-05 | Admin currently owns moderation reports/cases; support tickets are not established as a separate domain in the inspected module contract. | User support/complaints with attachments, replies, status, and history. | Determine whether this is a distinct support domain or a bounded Admin case type before adding tables/routes. Do not conflate private support cases with public content reports. |

A conflict is resolved only by an explicit product-owner decision or by a verified compatibility design that preserves both behaviors.

## 6. Verification and acceptance

Before calling this integration complete, verify all of the following:

1. Registration, phone verification, login, logout, and role boundaries.
2. Duplicate artisan-profile prevention and phone-change identity stability.
3. Arabic RTL and English language switching.
4. Manual wilaya/municipality selection and distance-based discovery without mandatory GPS.
5. Bottom navigation, role-aware destinations, unread counts, and deep-link/back behavior.
6. Artisan profile creation, edit, 15-image limit, and ownership isolation.
7. One-Reel-per-artisan enforcement, replacement, deletion, full-screen viewing, likes, comments, and admin ordering/duration.
8. Image/text messaging, rejection of video attachments, one conversation per pair, per-user hide semantics, restoration on new message, and unread state.
9. Support complaint submission, image attachment, status, Admin response, and history.
10. Ad placement, schedule/duration, pause/remove, supported creative type, frequency cap, and signed event tracking.
11. Moderation pre-check, reporting, temporary hide, Admin review, removal reason, and audit history.
12. Security and privacy: ownership checks, role guards, input validation, rate limiting, safe attachment handling, and no cross-user data leakage.
13. Performance and accessibility across mobile and desktop.
14. Relevant unit, integration, E2E, architecture, typecheck, lint, and workspace build checks.

## 7. Execution order

1. Implement easy, additive, non-conflicting improvements first (navigation, UI polish, missing links, simple validation, and documentation) without waiting for unrelated blockers.
2. Complete compatible frontend and backend work that uses existing schemas and APIs.
3. Verify each small change when the user's current validation pause is lifted; record unverified source-only changes honestly.
4. Continue through medium-complexity work that can preserve current Amel behavior.
5. Defer high-risk schema rebuilds, identity migration, provider-dependent email/media/maps, direct messaging model changes, billing, and other conflict-bound work to the final phase.
6. Resolve each deferred conflict separately before changing its behavior; do not let one blocker stop unrelated work.
7. Keep all repository changes directly on `main`; do not create development branches.
8. Update the Amel Constitution, Project State, and Session Handoff with evidence-backed results. Do not deploy, provision paid services, or mutate production without explicit approval.

## 8. Current status

This specification records approved Mona requirements and integration constraints. It does not claim that any of these behaviors are already implemented in Amel. Each requirement must be marked VERIFIED, IMPLEMENTED-NOT-VERIFIED, PLANNED, UNKNOWN, or BLOCKED based on current source and test evidence.


## 9. Detailed implementation map

The full requirement-by-requirement status map and expanded conflict register are maintained in [MONA_AMEL_REQUIREMENTS_MATRIX.md](./MONA_AMEL_REQUIREMENTS_MATRIX.md). Read that matrix together with this specification before changing product behavior. The matrix records the initial source-review status and identifies the decisions that must remain unchanged until explicitly resolved.


## 10. Superseding authentication decision — 2026-12-25

This section records the product owner's later explicit decision and supersedes the email/password and legacy phone/OTP transition wording in sections 2.1 and 6 for the public authentication flow.

- Google and Facebook are the only public registration and sign-in methods.
- Phone is optional.
- Passwords, email/password registration, phone OTP and SMS are not part of the public authentication flow.
- Provider identities are keyed by immutable provider subject; email alone must not auto-link accounts.
- Public signup may request only customer or artisan. Admin privileges remain server-side.
- The accepted decision is [ADR-010: Google and Facebook Authentication](../decisions/ADR-010-google-facebook-auth.md).
- The earlier email/password migration assessment is superseded and must not be implemented.
- Provider configuration and real Google/Facebook user journeys remain verification gates; CI mocks do not prove live OAuth.
- Production D1 migrations, secret changes and deployments require separate explicit approval.
