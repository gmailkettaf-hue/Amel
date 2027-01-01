# Migration 0050 — Reels admin priority

- Adds an additive integer priority (0–100) to Reels. Existing records default to 0 and retain their current chronological ordering.
- The public feed orders by admin priority, then publication timestamp and Reel ID. Cursor pagination includes the priority key and still accepts the previous two-part cursor format.
- Only authorized administrators can update priority; the feed ranking value is never accepted from public or artisan requests.
- Apply in staging after CI. Do not apply to production until a staging smoke test verifies feed ordering and pagination.
- Rollback is forward-compatible: revert the application code and leave the column in place. If ranking must be neutralized before code rollback, set all `admin_priority` values to 0. Do not drop the column or rebuild the `reels` table.
