# Migration 0048 — Advertising media assets

## Change
Creates `advertising_media_assets`, an additive D1 metadata table for image and MP4 assets uploaded for advertising campaigns. It records the owner, unique R2 object key, media and content types, byte size, lifecycle status, and timestamps. An owner/status/creation-time index supports owner-scoped asset listing. The migration does not store media bytes in D1 and does not change existing campaign or media rows.

## Rollout
- Apply only after CI has passed and the target D1 database has a verified backup.
- Confirm the existing `users` table and the configured `MEDIA_BUCKET` binding are available before enabling upload routes.
- Deploy the matching Worker code and apply this migration to staging first.
- Verify upload metadata creation, owner-scoped access, ready/deleted status transitions, campaign association, and authorized media delivery in staging.
- Keep production unchanged until staging verification is complete and production rollout is explicitly approved.

## Rollback / recovery
For an application rollback, disable advertising upload and media-delivery routes and roll back the Worker code while leaving `advertising_media_assets` and its index in place. This is the preferred rollback because it preserves ownership metadata and avoids orphaning R2 objects.

Do not drop the table as a routine rollback. If complete schema removal is ever required, first stop all writes, export and verify the table contents, inventory every referenced object in the existing R2 bucket, and determine whether each object must be retained or deleted under an approved retention decision. Verify that no deployed code, campaign material, or other schema object depends on the table, then obtain explicit approval before performing a separately reviewed cleanup migration. Never delete the shared R2 bucket or unrelated Reel media as part of this rollback.

## Data and compatibility
The table is created empty. Existing advertising campaigns and legacy materials are not modified. The foreign key references `users(id)` with cascade deletion; deleting a user can therefore remove that user's metadata rows, so the corresponding R2 object lifecycle must be handled by the application cleanup process. R2 object bytes remain outside D1. The migration is additive and contains no destructive SQL.
