# AMAL Media Lifecycle — Implementation Decision Record

**Status:** approved preparation direction; production media activation remains blocked.  
**Date:** 2026-12-28.  
**Scope:** artisan portfolio images and Reels video uploads.

## Owner instruction

The owner requested completion of the media upload system while prohibiting the purchase or activation of new paid SMS/video services without a separate cost decision. This supersedes the earlier preparation-only request to the extent of authorizing implementation planning and source work; it does **not** authorize hidden paid usage or an unbounded provider activation.

## Non-negotiable constraints

- Do not activate the existing Mux upload flag or make provider API calls.
- Do not provision a paid video service or subscribe to an add-on.
- Do not create a storage bucket until current pricing/free allowance and account billing behavior are verified and a hard cost/usage ceiling is configured.
- Keep uploads fail-closed when no approved storage/processing binding exists.
- Do not expose storage credentials or accept client-selected object keys.
- Do not publish unscanned/unmoderated assets.
- No upload success may be shown to a user until the object and metadata are verified.

## Required complete lifecycle

1. Authentication and active-account/role verification.
2. Server-side ownership checks.
3. Per-artisan quota reservation: up to 15 portfolio images; Reels quota remains governed by D-012.
4. MIME allowlist, extension/signature agreement, byte-size ceiling, checksum and actual object-length verification.
5. Private quarantine storage and safe processing.
6. Malware/content safety scanning appropriate to accepted file types.
7. Image metadata stripping, safe re-encoding/thumbnail generation.
8. Video transcoding to supported adaptive playback renditions.
9. Admin moderation and explicit approval before public delivery.
10. Signed or otherwise access-controlled delivery where content is not public.
11. Owner delete, moderation removal, retention/deletion and backup expiry.
12. Idempotent cleanup of failed uploads/orphan objects.
13. Rate limiting, abuse controls, cost ceilings, usage metrics and alerts.
14. Recovery, audit trail, staging E2E and real-device acceptance.

## Provider boundary

R2 may be evaluated for object storage; it is not a video transcoder. Mux exists in source but is not authorized for activation under this instruction. A free/open-source processing worker may be evaluated only after checking Cloudflare Worker CPU/memory/size limits and whether a supported processing runtime exists; do not pretend that an ordinary Worker can safely transcode video.

## Current implementation facts

- A provider-neutral contract exists at `docs/architecture/provider-neutral-media-contract.md`.
- Reels owns the media metadata table.
- Legacy Mux create-upload and status routes are guarded by `MUX_UPLOADS_ENABLED=true` and remain disabled by default.
- The Reels UI has a video upload interaction, but the existence of a button/source path does not establish an operational pipeline.
- The current repository has no approved R2 bucket/binding, malware scanning, image transformation pipeline, or complete video transcoding/delivery lifecycle verified end-to-end.

## Release status

**NOT COMPLETE / NOT ENABLED.** The system must remain explicitly unavailable until an approved provider and complete pipeline pass staging acceptance. This is intentional safety behavior, not a product success claim.
