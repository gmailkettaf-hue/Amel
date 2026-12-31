# Reels Module

**Status:** Reels schema, publication policy, repository, service, and HTTP API are present on `main`. This is a source-presence statement only: current-main tests/build/CI are paused and the media pipeline and standalone frontend are not release-ready.

## Public module API
- `registerReelsRoutes(app)`
- `getReelsMetrics(db)` — bounded Admin dashboard aggregate, queried inside Reels.

## Ownership
Reels owns `reels`, `reels_feed`, `reel_interactions`, `reel_comments`, `reel_follows`, `reel_reports`, `reel_moderation_audit`, `reel_publication_audit`, and `r2_media_assets`. Migrations 0015–0017 establish content lifecycle, feed/engagement, and moderation audit; `0023_reel_publication_audit.sql` adds publication-decision audit; `0021_mux_media_assets.sql` is retained as historical legacy schema; `0047_r2_media_assets.sql` adds R2 object metadata. New uploads and playback use the private R2 bucket binding only.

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

The standalone Reels frontend consumes this contract, inserts clearly labeled sponsored cards after every five organic Reels, records an impression only when at least half of the card is visible, and records clicks with the matching signed token. When inventory is unavailable, the organic feed continues normally.

## Boundaries
Accounts owns identity; Artisans owns professional profiles; Admin owns administrative authorization. Reels does not write other modules’ tables or own requests, quotes, services, messaging, or payments. The current Artisans schema has no professional approval/suspension state, so this implementation does not claim such a check. The legacy Mux route and provider service have been removed from the runtime source. R2 uploads require an authenticated active publisher and the environment's `MEDIA_BUCKET` binding.

## Release blockers
R2 video upload and private playback routes are implemented with MP4 signature checks, a 50 MiB per-file cap, one active Reel asset per account, a 7 GiB production plus 1 GiB non-production application storage reservation ceiling, owner checks, and publication-gated playback. R2 does not transcode video; upload accepts MP4 files directly. Reel posters are optional client-extracted JPEG frames stored as separate private R2 objects; generation is best-effort and uses no transcoding service. Image portfolio uploads, deletion/retention automation, media scanning, and full CI verification remain separate release blockers.

## Verification checkpoint
Historical checkpoint: feature-branch head `d7a08ec31c67b23cb234f846bfdac2249f678cd1` passed CI run `51108254836` (typecheck, lint, architecture validation, unit/integration tests, E2E, workspace build). That result does not validate the current `main` head or later changes. Current-main automated validation remains paused by owner instruction.

## Remaining blockers
A provider-neutral media contract plus approved storage/transcoding provider, upload authorization and scanning, trusted processing worker, playable delivery, retention/deletion and monitoring remain unimplemented. A complete vertical-video client remains release work. Report triage and report-review audit are implemented; media-linked moderation remains blocked by the deferred media pipeline. No paid provider or production resource may be activated without explicit approval.

## Media-provider decision
Superseding ADR-011 selects Cloudflare R2 Standard for private media object storage. The existing `amalmedia` bucket is bound to the backend Worker in staging and production configuration; object keys are separated by environment prefix. R2 does not provide transcoding, so only browser-compatible MP4 is accepted. No production deployment or database migration has been run by this change. Test doubles are isolated to tests and must not appear as real published media.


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


### قياس مشاهدة Reels من جهة الخادم — 2026-12-31

- أضيفت جلسات مشاهدة عامة مجهولة الهوية، مع تسجيل مدة المشاهدة والإكمال وإعادة المشاهدة داخل وحدة Reels دون اشتراط تسجيل الدخول.
- لا يثق الخادم بعداد يرسله العميل وحده: يحدّث المدة بمقدار لا يتجاوز الزمن المنقضي على الخادم (وبحد أقصى 15 ثانية لكل حدث)، ويرفض الأحداث المتقاربة أقل من 4 ثوانٍ.
- يحتسب الإكمال عند بلوغ 85% من مدة الفيديو وموضعه، وتُحتسب إعادة المشاهدة عند الرجوع الواضح في موضع التشغيل. لا تُستخدم هذه البيانات حالياً لترتيب الموجز أو الفوترة.
- لا تُخزّن هوية الحساب أو عنوان IP أو وكيل المستخدم بصيغته الخام؛ يُستخدم hash قصير العمر مشتق منهما لمنع إنشاء جلسات مكررة خلال نافذة عشر دقائق، وتُحذف الجلسات الأقدم من 30 يوماً عند إنشاء جلسة جديدة.
- أضيفت مجاميع مدة المشاهدة والإكمال والإعادات إلى قياسات وحدة Reels.
- الحالة: IMPLEMENTED — NOT VERIFIED. لم تُشغّل الاختبارات أو CI، ولم تُطبّق migrations أو يُنشر Staging/Production.
