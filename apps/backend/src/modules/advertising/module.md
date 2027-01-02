# Advertising module

Advertising owns advertiser requests, creative records, approval decisions, Admin-created campaigns, explicit activation, public delivery inventory, and impression/click measurement. CORE and Reels consume the public inventory contract; Reels receives the same currently active approved campaigns as Core, with surface-bound signed measurement tokens.

## Public module API
- `registerAdvertisingRoutes(app)`
- `getAdvertisingMetrics(db)` — bounded Admin dashboard aggregate.

## API and permissions
- Active customer/artisan: create a draft ad request, add its creative reference, submit it for review, and read only their own request status, creatives and report.
- Customers and artisans cannot approve, schedule, activate, pause, reactivate, or delete campaigns.
- Admin/super-admin: inspect and approve/reject advertiser requests; create campaigns directly; schedule/reschedule; explicitly activate or pause; reactivate; and delete campaigns.
- Customer/artisan request routes require auth → customer/artisan role → `advertising:request:manage` → input validation.
- Admin campaign management routes require auth → admin/super-admin role → `advertising:campaign:manage` → input validation. Admin review routes require `admin:moderation:manage`.
- `advertising:request:manage` is granted only to customer/artisan. `advertising:campaign:manage` is granted only to admin; super-admin retains wildcard permission.
- Public inventory and signed event ingestion remain public by design and validate their query/body schemas.

## Delivery contract
- CORE requests `GET /api/v1/advertising/inventory?surface=core`; Reels requests `GET /api/v1/advertising/inventory?surface=reels`. Both render only returned approved creatives and submit signed tokens to `POST /api/v1/advertising/events`.
- The inventory query and signed event tokens bind each impression/click to its actual surface (`core` or `reels`). Reels does not access Advertising tables or create/modify token fields.
- Inventory requires an approved campaign, approved creative, non-null `activated_at`, and a current schedule window.
- Approval does not activate or publish an ad. Admin activation is an explicit server-side operation. Pausing clears activation; reactivation is another explicit Admin operation.
- CORE is presentation-only: it must not access Advertising tables or implement campaign rules.

## State flow
Advertiser request: draft/rejected → pending_review → approved/rejected. Admin-created campaigns are approved at creation but remain inactive. Admin can schedule approved/paused campaigns and explicitly activate or pause them. Rejection and activation are separate decisions.

## Media and billing limitations
- `assetId` is currently an opaque reference only. Asset existence, ownership, scanning, upload, and media lifecycle are not verified or enabled. The UI must not claim that file upload works.
- No payment provider, wallet, billing, paid storage, targeting, ad auction, or fabricated analytics is enabled. Budget remains planning metadata only.

## Database ownership
Advertising owns `advertising_campaigns`, `advertising_creatives`, `advertising_events`, and `advertising_event_rate_limits`. Other modules must consume Advertising through its public HTTP contract or exported module API, not query these tables directly.

## Admin-controlled placement — 2026-12-27
- Migration `0037_advertising_admin_activation.sql` adds nullable `activated_at`. Existing approved campaigns remain hidden until Admin explicitly activates them.
- Admin can create a campaign and creative together, inspect all campaigns, schedule/reschedule, activate, pause, reactivate, and delete.
- Paid placements are available on Core and Reels. Campaign-level surface targeting, creative asset upload/scanning, budget spend accounting and billing remain gated; the current delivery contract distributes eligible activated creatives to both surfaces.


## Admin review boundary — 2026-12-31

- Campaign review state changes are exposed as prepared statements through the public Advertising module API. Admin orchestrates the transaction and owns the admin action-log write.
- Advertising does not query or mutate Admin-owned tables.


## Advertising media assets

- Advertiser uploads use the existing `MEDIA_BUCKET` R2 binding under an environment-prefixed `advertising/` key. No bucket or paid provider is provisioned by this module.
- Accepted formats: JPEG, PNG, WebP (10 MiB maximum) and MP4 (50 MiB maximum). The backend validates declared size, file signature, active account, upload origin, owner, and storage quota.
- Quotas are bounded to 100 MiB in Production and 50 MiB in other environments. The bucket remains shared with Reels; existing Reels quotas remain independently enforced.
- Public delivery is restricted to ready assets attached to approved creatives in approved, activated, in-window campaigns. Owner/admin preview uses authenticated download.
- Budget values remain planning metadata; upload does not charge an advertiser or activate billing.

- Private media previews use the dedicated `advertising:media:preview` permission for customers, artisans, and administrators; owner/admin checks remain enforced by the route.
