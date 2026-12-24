# Reels Module

**Status:** Reels schema, publication policy, repository, service, and HTTP API are present on `main`. This is a source-presence statement only: current-main tests/build/CI are paused and the media pipeline and standalone frontend are not release-ready.

## Public module API
- `registerReelsRoutes(app)`
- `getReelsMetrics(db)` — bounded Admin dashboard aggregate, queried inside Reels.

## Ownership
Reels owns `reels`, `reels_feed`, `reel_interactions`, `reel_comments`, `reel_follows`, `reel_reports`, `reel_moderation_audit`, `reel_publication_audit`, and `media_assets`. Migrations 0015–0017 establish content lifecycle, feed/engagement, and moderation audit; `0023_reel_publication_audit.sql` adds publication-decision audit; `0021_mux_media_assets.sql` adds provider metadata. The presence of `media_assets` and legacy Mux integration does not mean uploads are enabled or a complete media service is approved.

## Public API and behavior
Routes are registered by the backend composition root. The API supports feed and public detail reads, owner draft/library operations, likes, unique views, comments, reports, follows, and admin review. Authenticated mutations require the existing Accounts guard and check current account status and current role membership. Artisan ownership is checked against the authenticated publisher.

## Advertising integration
Advertising owns ad inventory, approval, schedules, signed tracking tokens, and event recording. Reels must not query Advertising tables or construct event payload fields.

- Fetch approved inventory from `GET /api/v1/advertising/inventory?surface=reels`.
- Render only returned creatives and retain their `impressionToken` and `clickToken`.
- Submit the matching token to `POST /api/v1/advertising/events` as `{ "trackingToken": "..." }`.
- Never omit the surface for Reels: the backward-compatible default is `core`.
- Tokens are short-lived and bound to `creativeId`, event type, and the `reels` surface. Do not persist them beyond the display interaction or manufacture/modify them.
- Advertising validates signature, expiry, current approval/schedule, replay nonce, and rate limit; it records the event with `surface='reels'`.

This is the backend API contract for the Reels client. The standalone Reels frontend remains a release blocker until it implements this consumer flow; documenting the contract does not claim that the UI integration is already shipped.

## Boundaries
Accounts owns identity; Artisans owns professional profiles; Admin owns administrative authorization. Reels does not write other modules’ tables or own requests, quotes, services, messaging, or payments. The current Artisans schema has no professional approval/suspension state, so this implementation does not claim such a check. The legacy Mux route source is retained for traceability but is disabled by default; both upload creation and status polling require MUX_UPLOADS_ENABLED=true in addition to credentials. Do not set that flag until a superseding media-lifecycle decision and cost approval exist.

## Release blockers
A media ADR, upload authorization, file validation, processing/transcoding, durable storage, playback delivery, deletion/retention, operational monitoring, independent Reels frontend, media pipeline and full CI evidence are required before production readiness. No paid provider or production resource may be activated without explicit approval.

## Verification checkpoint
Historical checkpoint: feature-branch head `d7a08ec31c67b23cb234f846bfdac2249f678cd1` passed CI run `51108254836` (typecheck, lint, architecture validation, unit/integration tests, E2E, workspace build). That result does not validate the current `main` head or later changes. Current-main automated validation remains paused by owner instruction.

## Remaining blockers
A provider-neutral media contract plus approved storage/transcoding provider, upload authorization and scanning, trusted processing worker, playable delivery, retention/deletion and monitoring remain unimplemented. A complete vertical-video client remains release work. Report triage and report-review audit are implemented; media-linked moderation remains blocked by the deferred media pipeline. No paid provider or production resource may be activated without explicit approval.

## Media-provider decision
Constitution 6.7: no paid media provider is connected or provisioned during current development. Keep future media integration behind provider-neutral contracts; do not add Stream/R2 SDKs, bindings, credentials, buckets, or upload endpoints that imply a working media service. Provider selection and activation are deferred to commercial launch after explicit cost approval. The Mux route guard now enforces this at runtime unless the explicit MUX_UPLOADS_ENABLED=true flag is set; credentials alone are insufficient. Until an approved decision, upload/processing/playback remain unavailable; test doubles are isolated to tests and must not appear as real published media.


## Authorization contract — 2026-12-24

- Public feed, public Reel detail, and public comments reads remain unauthenticated and validate their query/path input.
- Authenticated interactions (following feed, likes, views, comments, reports, follow/unfollow) require an active account, one of the supported account roles, and `reels:interact`.
- Draft creation, owner library, submit-for-review, and owner deletion require an artisan/admin publisher role plus `reels:publish`; ownership and artisan-profile checks remain in the handlers.
- Admin review, report triage, and audit endpoints continue to require admin role plus `admin:moderation:manage`.
- `reels:interact` is granted to customer, artisan, and admin roles; `reels:publish` is granted to artisan and admin. Super-admin retains wildcard permission.
- Protected routes must use the canonical middleware order: auth → role → permission → input validation.


## Atomic review submission — 2026-12-24

- Submitting a ready draft now moves `draft → processing → pending_review` through one D1 batch rather than two independent transactions.
- The second state update is conditional on the first update changing exactly one row, preventing a concurrent state change from interleaving between the two transitions.
- Existing `processing → pending_review` retry path remains available for records already in processing.
- Service-level regression coverage was added; tests remain unexecuted under the active validation hold.
