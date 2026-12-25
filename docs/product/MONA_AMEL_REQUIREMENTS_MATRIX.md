# Mona → Amel Requirements Matrix

**Purpose:** Track every approved Mona requirement against the existing Amel product without replacing Amel's current capabilities.
**Source:** `MONA_Technical_Specification_v1.0.docx` and explicit Mona decisions retained in the user's project context.
**Target:** `gmailkettaf-hue/Amel`, `main` branch only.
**Evidence rule:** This matrix is a source-review baseline, not a claim that a feature is complete. Recheck the live source and tests before changing a status.

## Status definitions

- **EXISTS / VERIFY:** A related Amel domain or capability exists; exact Mona behavior still needs implementation-level verification.
- **PARTIAL:** Some of the requirement is represented in current contracts or code, but material behavior is missing.
- **GAP:** No matching capability was established in the inspected module contracts.
- **CONFLICT:** Existing Amel behavior or an accepted ADR differs materially; do not silently replace it.
- **OPEN:** Mona's own specification leaves implementation detail undecided.

## Requirement matrix

| Mona section | Requirement to add | Amel owner / existing evidence | Initial status |
|---|---|---|---|
| 1–2 | Social discovery, artisan portfolios, Reels, interactions, follows, favorites, messaging, ads and moderation, while retaining Amel marketplace functions | Existing six frontends and 13 backend modules; Requests, Quotes, Services and Reviews remain part of Amel | EXISTS / VERIFY |
| 3 | Customer, Artisan and Admin roles with server-side authorization | Accounts, Customers, Artisans, Admin; fixed role guards | EXISTS / VERIFY |
| 4 | Public registration/login via Google and Facebook only; optional phone; no password, SMS or OTP | ADR-010 accepted; social-auth routes, provider identities, nullable phone and frontend controls are merged | IMPLEMENTED / PROVIDER VALIDATION OPEN — Google real-user journey pending; Facebook configuration incomplete |
| 5 | One stable identity per person; one artisan profile per account; prevent duplicates | Accounts owns identity; Artisans owns artisan_profiles | PARTIAL |
| 6 | Customer photo, first/last name, email; editable profile; private favorites/follows/activity history | Customers currently owns profile preferences and addresses | GAP / PARTIAL |
| 7 | Advanced artisan search, favorites, follows, likes and comments; no service request/quote/review in Mona scope | Catalog/Artisans/Reels; Amel Requests/Quotes/Reviews remain valid additional features | PARTIAL |
| 8 | Artisan name, profession, specialty, wilaya, municipality, phone, email; one profile Reel and up to 15 portfolio images | Artisans profile exists; ADR-005 defers media | PARTIAL / CONFLICT |
| 9 | Public/private field-level profile visibility | Artisans and Accounts; exact field exposure needs audit | OPEN |
| 10 | Artisan profile submission, Admin approval/rejection with reason and resubmission | Migration 0030 adds pending/approved/rejected states and review history; new profiles are private until approval, Admin has a review queue, rejection reason is mandatory, and artisans can resubmit. Existing profiles remain approved for continuity. | IMPLEMENTED IN SOURCE / PRODUCTION MIGRATION PENDING |
| 11 | Deleting artisan profile removes dependent portfolio/Reel/comments consistently | Existing deletion behavior requires source and migration audit | OPEN |
| 12–13 | Search by name, profession, wilaya, municipality and distance; manual location, optional customer GPS | ADR-004 allows optional coordinates but defers geocoding and distance ranking | CONFLICT / PARTIAL |
| 14 | Reels from Artisans and Admin; one profile Reel plus a separate one-per-day artisan publishing limit | Reels module and current free active-Reel policy exist; daily quota requires verification | PARTIAL |
| 15 | Full-screen vertical Reels, swipe up/down, autoplay on entry and pause on exit, publisher and engagement metadata | Reels app/API exists; standalone UX completion is a known release concern | PARTIAL |
| 16 | Admin duration/priority/edit/delete/reactivate; feed ordering by admin priority, recency and sponsored placement | Reels moderation and Advertising inventory exist; exact ranking policy is not fully established | PARTIAL / OPEN |
| 17 | Likes/comments on Reels and artisan photos; owner-only comment deletion; Admin moderation; prevent consecutive duplicate comments | Reels interactions exist; photo interactions and exact comment policy need verification | PARTIAL |
| 18 | Follow and favorite are distinct relationships | Reels owns follows; Customers now owns `customer_favorites` with add/list/remove APIs and customer UI, independent from follows | IMPLEMENTED / VERIFY |
| 19 | Home: Admin ad placement, compact horizontal Reels, featured artisans, recent portfolio photos, role-specific actions; no newest-artisans section | Core owns presentation; Advertising and Reels expose contracts; Constitution also specifies Core's 60/40 entry composition | PARTIAL / CONFLICT |
| 20 | In-app and email notifications for likes, comments, follows, messages, moderation and ads; unread count | Notifications owns durable in-app notifications; email delivery is not established | PARTIAL |
| 21–22 | Sponsored artisan Reels/photos; Admin home ads with image/video/link, duration, frequency cap and explicit sponsored label | Advertising owns campaigns, approval, inventory and signed tracking; payment, media and frequency controls are deferred | PARTIAL / CONFLICT |
| 23 | Customer–artisan private messaging, text and image attachments only | Messaging currently documents text-only and request-linked conversations | CONFLICT |
| 24 | Reports for account/Reel/photo/comment; automated pre-publication checks and temporary hiding | Admin moderation reports/cases exist; automated pre-publication media moderation not established | PARTIAL / GAP |
| 25 | Admin user/profile/content/report/ad management, restrictions, moderator permissions and dashboard statistics | Admin/Advertising modules exist; exact dashboard and permission coverage needs audit | PARTIAL |
| 26 | Deleted-content history, reason and traceable Admin decisions | Admin action log/audit exists; deleted-content retention coverage needs verification | PARTIAL |
| 27 | Private support complaints with image attachment, status, Admin reply and user history | Support API and private case lifecycle are implemented; customer/artisan/admin Support Center UI is now integrated. Image attachments remain blocked by the media lifecycle/provider decision. | PARTIAL / MEDIA PROVIDER GATE |
| 28–29 | Password/email/photo settings, permanent account deletion, public-profile visibility, dark/light theme; Arabic primary and English additional | Accounts/Customers and frontends exist; complete UX parity not verified | PARTIAL / OPEN |
| 30 | Defined media size/format/compression/storage/upload constraints | ADR-005 explicitly defers media uploads and storage provider | CONFLICT / OPEN |
| 31 | Backups, encryption, login abuse protection, monitoring, recovery, weak-network performance and device compatibility | Operations/security foundations exist; full acceptance requires evidence | PARTIAL |
| 32 | Logical backend domains for core, Reels, artisans, Admin, messaging/notifications and ads; test all critical flows | Amel is a Modular Monolith with domain modules, not independently deployed microservices | EXISTS / VERIFY |

## Conflict register — decisions required before code changes

### C-01 — Authentication and identity — product decision resolved
The original Mona import proposed email/password, but the product owner later selected Google and Facebook as the only public registration/sign-in providers in accepted ADR-010. Phone is optional; passwords, SMS and phone OTP are not part of the public flow. Provider identities use immutable provider subjects and must not auto-link by email alone. This later decision supersedes the earlier email/password requirement and the associated migration assessment. Google and Facebook real-provider journeys remain verification gates.

### C-02 — Geographic distance search
Mona requires distance-based artisan discovery and optional customer GPS. Amel ADR-004 explicitly defers distance ranking and geocoding for MVP, while allowing optional coordinate storage. Implementing distance ranking changes the accepted MVP boundary. Keep manual wilaya/municipality discovery available and do not introduce a paid maps/geocoding provider without approval.

### C-03 — Media and portfolio
Mona requires up to 15 artisan portfolio images, profile photos, Reel publishing and media ads. Accepted ADR-005 defers image/file uploads and storage pending a superseding media-lifecycle decision. The current source tree contains a Mux-backed Reels direct-upload/status-polling path and migration 0021, but migration 0021 is unapplied and this code does not provide portfolio-image or advertising-asset workflows or complete moderation, retention, deletion, and orphan cleanup. This is an unresolved source/decision conflict, not approval to enable Mux or R2. Do not provision providers, apply migration 0021, or claim media readiness until the media contract and provider/cost decision are explicitly approved.

### C-04 — Messaging model
Mona requires one conversation per customer/artisan pair and text/image messages with per-user hide semantics. Amel currently links conversations to service requests and stores text-only messages. A pair-wide direct conversation and image attachments must be designed additively so existing request-linked conversations and Amel's marketplace flows continue to work. Do not collapse or delete request-linked conversations.

### C-05 — Core navigation and home composition
Mona describes a persistent bottom navigation and a home with Reels, featured artisans and recent portfolio photos. Amel Constitution defines Core as presentation/navigation only, with independent app boundaries and a 60/40 top composition. Put navigation in the owning app experience; do not mount sibling app runtimes in Core or move business logic there. The exact location of the bottom bar and home sections needs a UI mapping.

### C-06 — Notifications
Mona requires in-app and email notifications. Amel's Notifications module is durable in-app only in its current contract. Email needs a separate provider-neutral delivery design, consent/preferences, templates, retries and cost/privacy review; do not assume email delivery exists.

### C-07 — Advertising and billing
Mona requires sponsored content, budgets, duration and impression limits. Amel Advertising records planning budgets and signed impression/click events but does not charge or reserve funds. Preserve that boundary: do not add payments, wallets, billing or money movement without a separate explicit product decision.

### C-08 — Support vs moderation reports
Mona's private support complaints must not be conflated with public-content reports. Reuse Admin infrastructure only where semantics fit; define private visibility, attachments, history and retention before creating or reusing tables.

### C-09 — Marketplace capabilities
Mona's social scope excludes service requests, quotes, bookings and artisan reviews. Amel already contains Requests, Quotes, Services and Reviews as marketplace capabilities. These remain part of Amel and must not be removed or hidden globally. The Mona social experience is additive; navigation must make both domains coherent.

### C-10 — Backend separation
Mona's architecture document describes logical backend domains and says the number of deployed services is undecided. Amel's accepted architecture is one Modular Monolith Worker. Keep logical module boundaries; do not split Workers, databases or microservices without measured need and approval.

## Safe implementation boundary

Work may proceed without changing the above decisions on:
- documenting the complete product mapping and ownership;
- auditing current UI/API/schema/tests against each requirement;
- implementing additive, non-conflicting UI and domain behavior that preserves Amel features;
- adding tests and documentation for existing behavior;
- preparing provider-neutral contracts without provisioning or claiming a live media/email/maps service.

**Execution priority:** do the easy, additive and non-conflicting work first. Continue with compatible work of moderate complexity next. Defer risky schema rebuilds, identity migration, external-provider integration, messaging model changes, billing, and other conflict-bound work to the final phase. A blocker in one requirement must never stop unrelated compatible improvements.

## Required per-feature evidence

Every row must eventually link to:
1. owning frontend and route/screen;
2. backend module and public API;
3. schema/table and migration, if any;
4. unit/integration/E2E tests;
5. verification result and commit.

No feature is COMPLETE merely because it is documented or a route exists.

## C-01 implementation audit update — superseded 2026-12-25

The earlier 2026-12-24 audit described an email/password and legacy phone/OTP target. That target was superseded by accepted ADR-010. The current public contract is Google and Facebook only, optional phone, and no password, SMS or phone OTP.

- Social-auth routes, immutable provider identity storage, nullable phone support and frontend controls are merged into `main`.
- Google provider configuration is present, but a real Google sign-in journey remains unverified.
- Facebook provider configuration remains incomplete; do not present it as working.
- Session refresh and logout remain supported.
- Do not implement email/password registration, password recovery, or public phone/OTP routes.
- The former [Email/Password Registration — Safe Migration Assessment](../architecture/email-password-registration-migration.md) is superseded and explicitly not an active migration plan.

**Implementation status:** SOURCE IMPLEMENTED / LIVE PROVIDER VALIDATION OPEN.


## Easy-improvement progress — 2026-12-24

- Customer mobile experience: added a fixed bottom navigation bar linking to Home, Discover, Service Request, Messages, and Account.
- Artisan mobile workspace: added a fixed bottom navigation bar linking to Home, Requests, Services, Messages, and Professional Profile.
- Both bars use the device safe-area inset and are limited to mobile widths; desktop navigation remains unchanged.
- This is an additive UI-only improvement. It does not change routes, backend contracts, data, or existing marketplace functions.
- Status: source updated and re-fetched from `main`; automated tests/builds were not run in this pass.


### Additional easy-improvement progress — Reels feed

- Reels feed now displays a loading status during the initial feed request and only shows the empty-feed state after loading has completed.
- This avoids confusing loading with an actually empty public feed and preserves the existing pagination behavior.
- Status: source change verified by re-fetch from `main`; automated tests/builds not run.


### Easy improvement — unread notification indicator

- Customer mobile navigation now displays the unread in-app notification count on the Account destination, using the existing `/api/v1/notifications` data and marking-read state.
- A message unread badge remains open because the current conversation response does not expose a verified unread count; no client-side guesswork was introduced.
- Status: source re-fetched and verified; automated tests/builds not run.

- The same unread notification badge is now present in the Artisan mobile Profile destination, using existing notification state; sign-out clears the in-memory list.


### Easy improvement — frontend accessibility baseline

- Customer, Artisan, Reels, Advertising and Admin now provide visible keyboard focus and respect the operating-system reduced-motion preference. Core already had both behaviors.
- Artisan and Admin sign-in errors now expose alert semantics to assistive technologies; Customer already had this behavior.
- Status: source re-fetched and verified; no automated tests/builds or runtime accessibility audit were run.


### Accessibility follow-up — Reels sign-in dialog

- Reels sign-in overlay now declares dialog/modal semantics and a labelled title; its close action is explicitly a non-submit button and authentication errors use alert semantics.
- Status: source change re-fetched and verified. Focus management/trapping is not claimed complete; no automated tests/builds or runtime audit were run.


### Accessibility follow-up — modal focus management and install help

- Reels login modal now manages keyboard focus (initial focus, Tab/Shift+Tab trap, Escape close, focus restoration) and locks background scrolling while open. Its entry controls identify the dialog behavior.
- Core install-help toggle now references its controlled help content using `aria-controls`.
- Status: source re-fetched and verified; no automated tests/builds, browser/device checks, or screen-reader audit were run.


### Accessibility and form behavior — explicit button types

- Customer, Artisan, Admin, Advertising and Reels now declare explicit button types for all buttons: non-submit actions use `type="button"`; form submission controls use `type="submit"`.
- Status: source re-fetched and scanned for all button tags in the five apps; no missing types found. No automated tests/builds or browser checks were run.


## Incremental verification update — 2026-12-24

| Requirement | Amel evidence / change | Status |
|---|---|---|
| Reels comment interaction should communicate request progress and recover from temporary load failures | `apps/reels/src/App.tsx`: separate comment loading/failure state, accessible loading announcement, and retry action; API contract unchanged | IMPROVED / VERIFY |

No automated checks were run for this update because the current test hold remains in effect.

| Reels comment composer | Explicit accessible name added to the comment input | IMPROVED / VERIFY |

## Accessibility implementation progress — 2026-12-24

- Authentication forms in Customer and Artisan now provide browser autofill metadata for username/email-or-phone identifiers, names, passwords, and OTP codes. Password metadata is mode-aware so registration uses `new-password` while login uses `current-password`.
- Admin login now marks its password as `current-password`.
- Customer, Artisan and Admin notification collections use polite live regions for asynchronous updates.
- These changes improve assistive-technology and mobile autofill behavior without altering account rules, API contracts, or stored data.
- Status: source re-fetched from `main`; automated tests/build/CI and real assistive-technology checks were not run.

## PWA installation UX — 2026-12-24

- Install flow now handles native browser prompt errors, presents an accessible error with a manual fallback, and offers manual instructions after a dismissed prompt. The install action is disabled after installation is confirmed.
- Evidence: `apps/core/src/InstallButton.tsx` and `apps/core/src/style.css`; commits `eec1fc584007b0060e2637502a8d2da96044a6ef`, `74ff8fd7cdbdcfb9dfdf7390f4bf941a48e11aae`, `8286e3ca7432e9ea9d8bb23e8f03b7deb1811aa8`.
- Status: source-level change and re-fetch verification complete; browser behavior and automated checks remain unverified under the current test hold.

## Reels interaction reliability and link isolation — 2026-12-24

- Comment loading now rejects stale asynchronous responses when users switch between Reel comment panels or close a panel; comment submission refreshes only the still-current panel.
- Follow/comment controls have clearer accessible names and expanded/collapsed state semantics.
- External links that open a new tab explicitly isolate the opener context using `noopener noreferrer` in CORE sponsored content and Advertising review destinations.
- Status: code changes committed and source-level verification pending final re-fetch; no tests/build/CI or live assistive-technology checks run.

## Messaging UI reliability — 2026-12-24

- Customer and Artisan chat panels now protect against out-of-order message-history responses when users switch conversations. Old messages are cleared during the transition.
- Sending a message is bound to the conversation and text captured at submission time; completion does not refresh a different conversation or erase a newer draft.
- Customer artisan search results are protected from out-of-order responses when users rapidly change search/category filters.
- These are reliability improvements to existing Amel functionality; no API contract or database behavior changed.

- Admin-side external campaign destinations opened in new tabs now use `noopener noreferrer`; this is a security hardening of the existing review UI, with no product/API changes.

- Customer-side request guards are initialized within the Customer app component; follow-up correction committed as `21d22e378edaf9857601c9cf6f164d93debdf4f7`.


## Incremental reliability update — 2026-12-24

| Existing Amel behavior | Change | Status |
|---|---|---|
| Advertising campaign creative selection and loading | Discard stale creative-list responses, invalidate pending loads when selection is cleared or session ends, and preserve the user's current selection after asynchronous creative creation | IMPROVED / VERIFY |
| Advertising campaign and creative forms | Capture the form element before asynchronous submission and reset that exact form only after success | IMPROVED / VERIFY |
| Reels feed refresh and pagination | Ignore stale feed responses when a newer feed reload has started, preventing old pages from replacing or contaminating the current feed | IMPROVED / VERIFY |

These are client-side reliability changes to existing Amel features. No Mona product requirement, API contract, database schema, media provider, or deployment behavior was changed. Source re-fetch verification only; automated tests/build/CI and browser checks remain unrun under the current test hold.


### Further client reliability improvements — 2026-12-24

| Existing behavior | Improvement | Status |
|---|---|---|
| Advertising workspace refresh | Campaign, review-queue, and report results are applied only for the latest refresh; sign-out invalidates pending workspace loads | IMPROVED / VERIFY |
| Reels following and personal library | Stale responses are discarded and pending requests are invalidated on sign-out; the library is cleared on logout | IMPROVED / VERIFY |

These changes preserve current product behavior and do not alter Mona requirements, API contracts, database schema, or external services. Source-level review only; automated checks remain unrun.


### Admin workspace reliability — 2026-12-24

| Existing behavior | Improvement | Status |
|---|---|---|
| Admin dashboard refresh across moderation, notifications, Reels, advertising, accounts, outbox, catalog, audit, and metrics | Version each refresh, discard stale responses after a newer load, invalidate pending loads on sign-out, and clear session-scoped dashboard state | IMPROVED / VERIFY |

This protects the existing administration experience without changing authorization, API contracts, or stored data. Source-level review only; automated checks remain unrun.


### Artisan workspace reliability — 2026-12-24

| Existing behavior | Improvement | Status |
|---|---|---|
| Artisan dashboard loads profile, offerings, catalog, requests, services, conversations, and notifications | Ignore an earlier dashboard response after a newer refresh; invalidate pending dashboard/conversation loads on sign-out and clear session-scoped state | IMPROVED / VERIFY |

This is a client-side reliability improvement; no artisan feature, API contract, or database behavior changed. Automated checks remain unrun under the current hold.


### Customer session and application resilience — 2026-12-24

| Existing behavior | Improvement | Status |
|---|---|---|
| Customer requests, profile, addresses, notifications, conversations, and quotes | Version asynchronous reads, discard stale responses, invalidate pending reads on sign-out, and retain public discovery results | IMPROVED / VERIFY |
| Shared account session refresh and logout | Prevent stale refresh responses from restoring credentials after logout or replacing a newer login; clear local credentials immediately on logout | IMPROVED / VERIFY |
| Customer, Artisan, Admin, Reels, and Advertising app rendering | Add a shared error boundary and accessible recovery screen; Core retains its existing boundary | IMPROVED / VERIFY |
| Core sponsored inventory and impression tracking | Ignore stale inventory responses and prevent duplicate first-impression events during Strict Mode effect replay | IMPROVED / VERIFY |

These are reliability and recovery improvements to existing Amel experiences. They do not change product permissions, API contracts, database schema, or Mona feature scope. Automated validation remains pending under the current test hold.


### Authentication session isolation — 2026-12-24

| Existing behavior | Improvement | Status |
|---|---|---|
| Automatic 401 refresh and retry | Bind retries to the originating session generation so delayed requests cannot be replayed under another signed-in account | IMPROVED / VERIFY |
| Logout and server-side token revocation | Clear local credentials immediately and complete local logout even when the revocation request fails due to network unavailability | IMPROVED / VERIFY |

These changes harden the existing session flow without changing login methods, roles, or API contracts. Automated validation remains pending under the current test hold.


### Account entry and Reels interaction reliability — 2026-12-24

| Existing behavior | Improvement | Status |
|---|---|---|
| Login, registration, and OTP verification through shared API client | Exclude account-entry endpoints from automatic 401 session refresh/replay | IMPROVED / VERIFY |
| Reels comment composition | Preserve a newer draft and avoid refreshing an inactive Reel after a delayed comment submission | IMPROVED / VERIFY |
| Reels feed pagination | Prevent duplicate requests for the same cursor during rapid repeated activation | IMPROVED / VERIFY |

No user-facing product capability or backend contract was changed. Automated validation remains pending under the active test hold.


### Logout data isolation — 2026-12-24

| Application | Logout behavior improvement | Status |
|---|---|---|
| Customer | Clear private profile, address, message, and authentication drafts while retaining public artisan discovery | IMPROVED / VERIFY |
| Artisan | Clear profile, service, quote, message, and authentication drafts | IMPROVED / VERIFY |
| Admin | Clear dashboard data, catalog drafts, search input, and authentication fields | IMPROVED / VERIFY |
| Reels | Clear account-specific likes/follows, library, comment/upload drafts, selected file, and credentials | IMPROVED / VERIFY |
| Advertising | Clear campaigns/reports/creative state, account identifier, password, and transient notices | IMPROVED / VERIFY |

These changes prevent one account's private interface state from remaining visible after sign-out; they do not change public content or backend data.


### Reels account-session isolation — 2026-12-24

| Existing behavior | Improvement | Status |
|---|---|---|
| Reels likes, follows, comments, submissions, and video upload workflow | Ignore delayed action results after sign-out or a different login so one account's responses cannot repopulate another account's UI | IMPROVED / VERIFY |

This is client-side session isolation; Reel APIs and publishing rules are unchanged. Automated validation remains pending.


- Follow-up reliability detail: comment failure messages are scoped to the originating active Reel and session, preventing stale errors from appearing in another Reel's comments panel. Commit: `b7a6e40cf1aed100d249ea3533239753af3ed7a7`.


### Session-bound responses and PWA safeguards — 2026-12-24

| Existing behavior | Improvement | Status |
|---|---|---|
| Authenticated API requests across Customer, Artisan, Admin, Reels, and Advertising | Discard responses belonging to a session that was replaced or signed out; suppress the typed cancellation in UI error handlers | IMPROVED / VERIFY |
| Brand navigation in Customer, Artisan, and Admin | Replace no-op hash links with real home/root destinations | IMPROVED / VERIFY |
| Reels media and in-app tab navigation | Provide accessible media title/label and explicit selected state for feed/library buttons; defer external player script | IMPROVED / VERIFY |
| Static delivery across all six applications | Add baseline MIME, referrer, and frame-embedding security headers | IMPROVED / VERIFY |
| PWA offline shell | Improve checked-in service-worker fallback asset caching; generated production worker continues to precache emitted assets | IMPROVED / VERIFY |

No Mona product rules or backend contracts were changed. Automated validation remains pending under the active test hold.


### Account security boundary — 2026-12-24

| Area | Current behavior | Status |
|---|---|---|
| IP-based account throttling | Trusts Cloudflare `CF-Connecting-IP` only; does not accept spoofable `X-Forwarded-For` fallback | IMPROVED / VERIFY |
| Session transition race protection | Rejects stale results from any in-flight API request when the authenticated session generation changes | IMPROVED / VERIFY |

These are implementation hardening changes and do not alter Mona's product requirements or authentication migration decisions.


## Frontend integration, async-state, and accessibility review — 2026-12-24

Source review baseline: `8733be7ec992b4dac810dd8c7d41f06cba6c11a8` on `main`. This pass reviewed the six frontend application entry surfaces, shared API/session client, styling/accessibility conventions, and the frontend API paths against the registered backend routes.

- Shared API client: re-check the session generation after parsing both successful and failed response bodies. A logout or account replacement during `response.json()` can no longer allow a stale payload/error to escape as if it belonged to the current session.
- Customer and Artisan messaging: switching conversations clears the previous conversation's unsent draft. A delayed send response clears a draft only if its conversation and draft generation are still the same, preserving text entered after submission or in another conversation.
- Customer: initial public discovery failures are surfaced instead of silently appearing as empty content; expected stale-session cancellations are suppressed. Private request/service loading now has an explicit status announcement.
- Artisan: the initial dashboard load now exposes an accessible loading status rather than presenting empty-state content as if loading had completed.
- Admin: failures in optional dashboard sections (Reels moderation/reports/audit, advertising review, user listing, Outbox, catalog, admin audit, and metrics) are collected and shown as a partial-load warning instead of being indistinguishable from genuinely empty datasets.
- Advertising: failed per-campaign report requests are no longer silently dropped; partial reporting failures are surfaced while successful campaign reports remain available.
- Customer, Artisan, and Admin: a restored session that lacks the app's required role is locally logged out rather than left resident behind a signed-out screen.
- Static cross-checks: all inspected internal hash links resolve to an element ID; all inspected buttons declare an explicit type; external new-tab links include opener isolation; keyboard focus-visible and reduced-motion rules are present in the six app stylesheets. Frontend API paths reviewed in this pass correspond to registered backend route families; no route mismatch was identified in the inspected paths.

Status: source changes committed directly to `main` and the edited files re-fetched from GitHub. No tests, typecheck, build, CI, browser/device checks, D1 changes, migrations, deployments, provider activation, or paid services were performed. Automated verification remains paused under the user's instruction. Treat these changes as **SOURCE UPDATED / NOT FUNCTIONALLY VERIFIED**.


## Media lifecycle decision enforcement — 2026-12-24

| Requirement / decision | Amel source evidence | Status |
|---|---|---|
| Keep media upload unavailable until ADR-005 is superseded and provider cost is approved | Existing Mux upload and status routes now require the explicit MUX_UPLOADS_ENABLED=true opt-in; unset/false fails closed even if credentials are present. No flag or credentials were configured. | ENFORCED IN SOURCE / RUNTIME NOT VERIFIED |

Migration `0021_mux_media_assets.sql` is recorded as applied in production, staging and loadtest in the live 2026-12-24 ledger. This change does not establish a complete media lifecycle or authorize Mux/R2 activation. No automated checks or deployment were run.


## Backend authorization and media-reference review — 2026-12-24

| Area | Source review result | Status |
|---|---|---|
| Authentication / role freshness | Bearer JWT is verified; active account and current D1 roles are reloaded per request. | SOURCE CONFIRMED / RUNTIME UNVERIFIED |
| Session lifecycle | Refresh rotation is single-use via D1 batch; logout revokes by refresh-token hash. | SOURCE CONFIRMED / TESTS PAUSED |
| Resource ownership | Customer request, customer quote decisions, conversation participants, service participants, campaign owner and Reel publisher checks are present in reviewed routes. | SOURCE CONFIRMED / RUNTIME UNVERIFIED |
| Messaging blocks | Send rejects either-direction block relationships. | SOURCE CONFIRMED |
| Edge rate limiting | Live Cloudflare rules were not read/verified; D1 limits do not prove edge controls. | UNVERIFIED |
| Production OTP | Provider is unconfigured and production fails closed; development code/staging bypass remain environment-gated. | CONFIGURATION REQUIRED |
| Advertising media asset ownership | Creative assetId is accepted as an opaque string without proving asset ownership/readiness/moderation. | GAP — DO NOT TREAT MEDIA DELIVERY AS READY |
| Conversation hide/delete semantics | Participant list/history/send are implemented; per-user hide/mute/delete semantics need product-contract reconciliation. | PARTIAL / DECISION CHECK |

No migrations, deployments, tests, builds, or Cloudflare configuration changes were made.

## Frontend environment-link and Edge protection review — 2026-12-24

| Area | Source/provider finding | Status |
|---|---|---|
| Core links in Staging | Staging Pages workflow omits the five app destination variables consumed by Core; relative fallback paths do not target the independent staging Pages projects. | GAP — SOURCE CONFIRMED |
| Advertising/Reels return navigation | Both applications hard-code the production Core origin, so staging previews navigate to production. | GAP — SOURCE CONFIRMED |
| Pages CSP / Service Workers | Six apps have restrictive script CSP; Reels adds the jsDelivr player origin. Checked-in workers bypass API requests and do not force `skipWaiting`. | SOURCE REVIEWED / RUNTIME UNVERIFIED |
| Cloudflare Edge Rate Limiting | Connected account has no Zones and no custom account ruleset; only the managed free ruleset is listed. | UNVERIFIED / BLOCKED BY NO CONNECTED ZONE |

No app/workflow source was changed because doing so could trigger the push-based Staging deployment. No provider configuration, deployment, migration, build, test, typecheck, lint, or CI was run.


## Live deployment/schema parity and operational controls — 2026-12-24

| Area | Live evidence | Status |
|---|---|---|
| Production Worker parity | Production Worker version 12 was created 09:28 UTC; the current main changes for Advertising event integrity, Outbox DLQ replay metadata and Reel publication audit were committed later. | BLOCKED — DEPLOYED VERSION STALE RELATIVE TO MAIN |
| Production D1 schema | 21 migration records; missing Advertising event integrity, Outbox DLQ replay metadata and Reel publication audit schema. Direct schema reads confirm missing `advertising_event_rate_limits`, `event_nonce`, `_outbox_dlq.partition_key` and `reel_publication_audit`. | BLOCKED — SCHEMA DRIFT |
| Staging D1 schema | 25 migration records and all four schema elements above. | SCHEMA PRESENT / RUNTIME ACCEPTANCE NOT RUN |
| Loadtest D1 schema | 24 migration records; Reel publication audit migration is absent. | PARTIAL |
| Worker observability | Cloudflare API reports Workers Logs and Traces disabled for production and staging; `logpush=false`. | GAP — CONFIGURATION NOT ENABLED/VERIFIED |
| Staging OTP bypass | Secret binding exists; its value is not visible through read-only metadata. | VERIFY SECRET VALUE / KEEP FAIL-CLOSED |
| Mux credentials | Production Worker has Mux secret bindings; no credential values were read. Upload activation remains guarded off by default in source. | CREDENTIALS PRESENT / FEATURE NOT APPROVED |

Production migration/deployment is not authorized by this audit. No database or Cloudflare configuration was changed.


## Authentication decision supersession — 2026-12-25

ADR-010 is the authoritative product decision and supersedes the earlier C-01 email/password target and row 4 wording. Google and Facebook are the only public sign-in/registration providers; phone is optional; no password, SMS or phone OTP is required. The former email/password migration plan is superseded. Source implementation is merged, but live Google sign-in still requires a real user journey and Facebook configuration remains incomplete. A green mocked E2E run is not proof of OAuth provider operation.


## Social platform implementation batch — 2026-12-25

A feature branch adds the following source changes for review:

- Customer favorites are stored independently from Reels follows and exposed through customer API and discovery UI.
- Participants can hide and restore their own request-linked conversations; hiding does not delete history or affect the other participant. The customer UI exposes both active and hidden lists.
- A private Support module provides owner-scoped case creation/list/history/replies, admin case list/history/replies, and admin status management.
- Migration `0029_social_platform_interactions.sql` creates the additive tables. It is committed to the repository but has not been applied to production.
- Automated tests cover favorite idempotency, participant-specific conversation visibility, support history, replies and closed-case behavior.

Explicitly incomplete: support image attachments, dedicated Support UI, artisan portfolio/media approval lifecycle, pair-wide conversations, production D1 migration, and production deployment. CI evidence is required before describing this batch as verified.
