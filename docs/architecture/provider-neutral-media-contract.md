# Provider-Neutral Media Contract (Preparation)

**Status:** Design contract only. No provider is selected and no upload endpoint is enabled.

## Product limits
- Artisan portfolio: maximum 15 image assets per artisan profile.
- Artisan free Reel publishing: maximum one active Reel per artisan, enforced by the Reels domain and existing D-012 policy.
- Portfolio video entries are not Reels and do not consume the Reel quota.
- Initial candidate file ceilings: image 8 MiB; Reel 50 MiB. These are not live limits until end-to-end validation and explicit activation.

## Domain metadata
Persist only provider-independent fields: id, owner_id, purpose (portfolio_image or reel_video), object_key, mime_type, byte_size, checksum, status, created_at, updated_at, deleted_at.
- object_key is opaque and generated server-side. Never store provider credentials or provider-specific upload URLs in domain tables.
- Status lifecycle: pending_upload → quarantined → processing → pending_review → published; failures and removals use explicit terminal/hidden states with audit records.
- Public URLs are resolved by the configured storage/delivery adapter, not persisted as authoritative asset identity.

## Storage adapter boundary
The future adapter must expose bounded operations equivalent to putObject(key, stream, contentType, contentLength, checksum), getObject(key) or a controlled delivery URL resolver, headObject(key), and deleteObject(key).
- The adapter is configured through a single optional binding. If absent, every upload/finalize operation fails closed with a clear unavailable response.
- No code path may silently fall back to Mux or another provider.

## Upload protocol
1. Authenticated Artisan API validates active account, artisan role, profile ownership, purpose, count quota, declared size and allowed MIME.
2. Backend reserves an asset record atomically in D1; quota reservation prevents concurrent requests from exceeding 15 images or one active free Reel.
3. Backend streams to a private/quarantine object key through the adapter; clients never receive storage credentials.
4. Verify actual byte count, file signature, checksum and object existence; do not trust filename or browser MIME.
5. Image/video processing and scanning run before publication. Video transcoding and playback renditions are a separate processing stage.
6. Admin/moderation approval is required before public delivery. Draft/private owner preview is access-controlled.
7. Deletion first marks the metadata record, then deletes the object idempotently; a bounded orphan-cleanup job reconciles failed deletes and abandoned reservations.
8. All mutations are audited and rate-limited. Usage/size ceilings are checked before accepting bytes; provider errors or unknown usage fail closed.

## API shape to implement with the adapter
- POST /api/v1/artisans/me/media/reservations — reserve one image slot or Reel slot; returns an opaque reservation ID and server-controlled upload instructions only when the provider is configured.
- POST /api/v1/artisans/me/media/:id/complete — verify object and transition into quarantine/processing.
- GET /api/v1/artisans/me/media — owner library and quota state.
- DELETE /api/v1/artisans/me/media/:id — owner-scoped soft-delete plus idempotent object cleanup.
- Reels publication remains owned by Reels; the Artisan domain must not write Reels tables.
The API shape is a proposal for the implementation phase, not a claim that these routes currently exist.

## Provider-specific activation checklist
When the owner chooses a provider (R2 is a candidate, not a decision):
- verify current pricing/free quotas and account-level limits;
- create the bucket only after explicit approval;
- bind the bucket to the backend Worker using a private binding;
- configure private-by-default access and a controlled delivery domain/route;
- configure CORS only if browser-direct uploads are deliberately chosen (the preferred contract above streams through the authenticated backend);
- configure lifecycle cleanup, observability, usage alerts and a hard operational ceiling;
- test upload, abort, retry, quota races, invalid-file rejection, moderation, playback, deletion and orphan cleanup in isolated staging;
- do not enable production uploads until all checks pass and cost approval is recorded.