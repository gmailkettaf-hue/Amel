# Migration 0048 — Reel poster metadata

- Adds nullable `poster_object_key` to Reels-owned `r2_media_assets`.
- Posters are optional JPEG objects stored privately in the existing `MEDIA_BUCKET`, next to the Reel MP4 object.
- The client extracts a representative frame locally; the backend validates JPEG markers, content type, size (300 KiB maximum), owner and ready-upload state.
- Poster reads are allowed only when the associated Reel is published and actively distributed.
- No transcoding, paid provider, public bucket access, or production migration is introduced.
- Apply in staging only after CI and staging Worker deployment prerequisites are satisfied.
