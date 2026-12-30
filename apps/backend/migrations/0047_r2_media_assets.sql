-- R2-backed media records. Keep the historical Mux table intact for audit/rollback;
-- new uploads and Reel playback use this provider-neutral table exclusively.
CREATE TABLE IF NOT EXISTS r2_media_assets (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_type TEXT NOT NULL CHECK (media_type IN ('reel_video','portfolio_image')),
  object_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  status TEXT NOT NULL CHECK (status IN ('uploading','ready','errored','deleted')),
  error_message TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_r2_media_assets_owner
  ON r2_media_assets(owner_id, media_type, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_r2_media_assets_key
  ON r2_media_assets(object_key);
