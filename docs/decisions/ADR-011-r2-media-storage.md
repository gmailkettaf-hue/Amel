# ADR-011: Replace Mux with Cloudflare R2 for Amal media storage

- Status: Accepted for implementation; production rollout remains gated by CI and explicit release verification.
- Date: 2026-12-30.
- Supersedes: ADR-005 provider-selection deferral and the Mux-specific upload implementation for Reel video storage.
- Approval: Explicit user instruction: “استبدل mux بr2”.

## Decision

1. Use the existing private Cloudflare R2 Standard bucket `amalmedia` as the object store for Amal Reel videos.
2. Access the bucket only through a Cloudflare Worker R2 binding named `MEDIA_BUCKET`. Do not expose S3 credentials, object keys, or public bucket access.
3. Separate objects by environment prefix (`staging/`, `production/`, etc.) within the bucket.
4. Store provider-independent object metadata in D1's additive `r2_media_assets` table. The legacy `media_assets` table and migration remain historical only; new code must not call Mux.
5. Accept MP4 container uploads only; browser codec compatibility is not guaranteed and no conversion is performed, verify the MP4 `ftyp` signature, and cap each Reel file at 50 MiB.
6. Enforce one active Reel video asset per regular artisan account and a reservation ceiling before uploading: 7 GiB in production and 1 GiB across non-production environments (8 GiB total). Admin and super_admin (platform owner/administrators) are exempt from the per-account one-Reel cap so they can publish multiple official Reels; the environment storage ceiling still applies to every role. Reject uploads when the storage limit cannot be verified or is reached.
7. Serve media only when its associated Reel is published and actively distributed. Support HTTP byte-range reads for progressive playback.
8. R2 is object storage, not a video transcoding service. Do not claim adaptive bitrate, HLS generation, codec conversion, thumbnail generation, or moderation scanning. These remain separate requirements if needed.
9. Do not deploy or apply migrations to production as part of this implementation branch. Validate in CI and staging first; production rollout requires a separate explicit release step.
10. Do not enable public bucket access or introduce any paid media service.

## Consequences

- The Mux API credentials and Mux Player CDN are no longer required by the Reel upload/playback path.
- MP4 playback is direct from the Worker-controlled R2 endpoint; client support depends on the uploaded MP4 codec being supported by the browser.
- R2 object storage is reserved up to 7 GiB in production and 1 GiB across non-production. This application-level reservation is not a billing alert or a Cloudflare billing hard-stop; Class A/B operation usage is not hard-capped in D1, so Cloudflare usage and charges must still be monitored.
- Portfolio image upload (15 images per artisan), image processing/scanning, retention, orphan cleanup, and admin media review are not implemented by the Reel-video replacement and must not be represented as complete.

## Rollout

- Bind `amalmedia` to `MEDIA_BUCKET` for the backend Worker in staging and production Wrangler configuration; environment prefixes isolate object keys.
- Apply the additive D1 migration in staging only after CI passes.
- Test upload authorization, file signature/type/size limits, owner isolation, early quota preflight before body transfer, the artisan one-Reel cap, admin multi-Reel publishing, environment storage reservation, R2 storage, range playback, unpublished-media denial, and deletion/retention behavior.
- Keep production deployment and production migration separate until staging verification and explicit approval.
