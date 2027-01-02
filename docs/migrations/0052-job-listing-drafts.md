# Migration 0052 — Private job listing drafts

## Purpose
Create the Jobs-owned private draft table. Draft rows are visible only to their creator through the authenticated `/api/v1/jobs/me` route. Publishing copies the draft into `job_listings` and removes the draft in one D1 batch.

## Forward migration
Apply `apps/backend/migrations/0052_job_listing_drafts.sql` after migration 0051. This migration is additive: it creates `job_listing_drafts` and its creator/update-time index, without changing existing tables or public listings.

## Rollback
Application rollback should disable the draft routes and draft UI while retaining the table. This preserves any unpublished drafts for a later redeploy.

For an isolated disposable environment only, export any drafts that must be retained, then drop `idx_job_listing_drafts_creator` followed by `job_listing_drafts`. This permanently deletes all unpublished drafts. Never perform this destructive rollback in production without explicit owner approval and a verified restorable backup. Published listings are stored separately in `job_listings` and are not removed by dropping the draft table.
