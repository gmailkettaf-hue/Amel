-- Internal showcase profiles use the same artisan tables and public card shape.
-- They are discoverable while unavailable, but are never eligible for marketplace activity.
ALTER TABLE artisan_profiles
  ADD COLUMN is_showcase INTEGER NOT NULL DEFAULT 0
  CHECK (is_showcase IN (0, 1));

CREATE INDEX IF NOT EXISTS idx_artisans_showcase_discovery
  ON artisan_profiles(is_showcase, approval_status, commune);
