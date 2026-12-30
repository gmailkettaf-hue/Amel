# Migration 0047 — R2 media assets

## Change
Creates the provider-specific metadata table for media objects stored in the private Cloudflare R2 bucket. The table records ownership, media type, object key, content type, size, lifecycle status, and timestamps. It adds indexes for owner/library lookups and object-key lookup.

## Rollout
- Apply only after the migration has passed CI and the staging database has been backed up.
- Confirm migration 0046 is already applied before applying 0047.
- Deploy the staging Worker with the `MEDIA_BUCKET` binding to the existing `amalmedia` bucket before enabling R2 upload traffic.
- Verify table creation, owner-scoped reads, upload status transitions, and private object playback in staging.
- Do not apply this migration to production as part of this change.

## Rollback / recovery
The migration is additive and does not alter or delete existing rows or legacy Mux schema. For an application rollback, first disable new R2 upload and playback routes and roll back the Worker code while leaving `r2_media_assets` and its indexes in place. This preserves media metadata for recovery and avoids orphaning R2 objects.

Do not drop the table as a routine rollback. If complete removal is ever required, first stop all writes, export and verify the table contents, inventory and preserve or explicitly delete every referenced R2 object under an approved retention decision, verify that no deployed code or other schema object depends on the table, and obtain explicit approval. Only then may the table and its indexes be dropped in a separately reviewed cleanup migration. Never delete the R2 bucket or legacy Mux table as part of this rollback.

## Data and compatibility
No existing records are modified. The migration creates an empty table. The `owner_id` foreign key references `users(id)`; media object bytes remain in R2 and are not stored in D1. The historical Mux schema is retained for audit and rollback compatibility.
