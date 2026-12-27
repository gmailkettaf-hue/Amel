# Advertising module

Advertising owns advertiser requests, creative records, approval decisions, Admin-created campaigns, explicit activation, public delivery inventory, and impression/click measurement. CORE and Reels consume the versioned public inventory contract; they do not implement campaign rules.

## Public module API
- `registerAdvertisingRoutes(app)`
- `getAdvertisingMetrics(db)` — bounded Admin dashboard aggregate, queried inside Advertising.

## API
- Advertiser (active customer/artisan): create/list owned campaigns, add creatives, submit a campaign for review, and read owned campaign reports.
- Admin/super-admin with moderation permission: inspect pending campaigns and approve/reject them.
- Public consumers: read only approved, explicitly activated, currently scheduled creatives from `GET /api/v1/advertising/inventory?surface=core`. The legacy `surface=reels` query remains accepted for compatibility but returns an empty inventory; paid placements are restricted to the single agreed Core homepage slot. The response includes short-lived signed impression and click tracking tokens bound to the creative, event type, and requested delivery surface.
- CORE/Reels delivery clients: request inventory with their own surface discriminator (`surface=core` or `surface=reels`) and submit the corresponding signed token as `{ "trackingToken": "..." }` to `POST /api/v1/advertising/events`. The signed token carries the `surface` discriminator (`core` or `reels`); clients must not construct or override event, creative, or surface fields. Invalid or expired tokens are rejected. The endpoint validates current campaign/creative eligibility and records the event inside Advertising.

CORE's permitted integration is presentation-only: request `surface=core`, read the public inventory, render an approved creative, and submit its issued tracking token for impression/click measurement. CORE must not access Advertising tables, implement campaign rules, or create/update/review campaigns. Reels must request `surface=reels`; it uses the same inventory and event endpoints but receives tokens cryptographically bound to the `reels` surface. Reels must not rely on the default `core` surface.

Campaign and creative ownership is checked on every advertiser operation. Unapproved content is never returned by inventory. Budget is stored as a planning amount in minor currency units only; this module does not charge, reserve, transfer, or store funds. Asset bytes/storage are external to this migration; `assetId` is a reference only.

## State flow
Advertiser request: draft/rejected -> pending_review -> approved/rejected. Admin-created campaigns are approved at creation but remain inactive. Campaign approval never publishes an ad: Admin must explicitly activate it. Admin may pause an active campaign; reactivation is another explicit Admin action. Public Core delivery requires approved campaign and creative, a non-null `activated_at`, and the current schedule window.

## Deferred deliberately
No payment provider, wallet, billing, ad auction, targeting profile, media upload provider, or fabricated analytics. More granular creative-level review, pause/resume operations, fraud controls and deduplicated impression policy can be added without changing CORE/Reels ownership boundaries.


## Media asset contract warning — 2026-12-24

- Campaign ownership and admin review are enforced, but creative creation accepts an opaque assetId and does not verify that the asset exists, is owned by the advertiser, or passed scanning/moderation.
- Because the approved media lifecycle is still deferred, advertising media delivery must not be considered production-ready. A future media decision must define asset ownership, upload, validation/scanning, moderation, retention, and deletion before enabling delivery.


## Authorization contract — 2026-12-24

- Campaign create/list, creative create/list, campaign submission, and owned campaign reports require an active supported account role plus `advertising:campaign:manage`, followed by input validation.
- Admin pending-campaign review remains admin/super-admin role plus `admin:moderation:manage`, followed by input validation.
- Public inventory and signed event-ingestion endpoints remain public by design and validate their query/body schemas.
- `advertising:campaign:manage` is granted to customer, artisan, and admin roles. Super-admin retains wildcard permission.
- Protected routes follow auth → role → permission → input validation.


## Database ownership

Advertising owns `advertising_campaigns`, `advertising_creatives`, `advertising_events`, and `advertising_event_rate_limits`. The event-integrity migration adds the nonce and IP-window rate-limit records; other modules must consume Advertising through its public HTTP contract or exported module API, not query these tables directly.
\n\n## Admin-controlled placement — 2026-12-27\n\n- Added migration `0037_advertising_admin_activation.sql` with nullable `activated_at`. Existing approved campaigns remain hidden until an Admin explicitly activates them.\n- Admin can create a campaign and creative together, inspect all campaigns, schedule or reschedule approved campaigns, activate, pause, reactivate, and delete. Approval and activation are separate operations.\n- The Core homepage remains the only paid placement. The legacy Reels inventory contract returns no ads. Signed tracking events are accepted only for Core.\n- Media upload, asset ownership/scanning, billing and paid storage remain unimplemented; the Admin UI accepts an existing asset reference only and must not imply that uploading is available.\n