CREATE TABLE IF NOT EXISTS advertising_media_assets (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE,
  media_type TEXT NOT NULL CHECK (media_type IN ('image','video')),
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg','image/png','image/webp','video/mp4')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  status TEXT NOT NULL CHECK (status IN ('uploading','ready','deleted')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_advertising_media_owner
  ON advertising_media_assets(owner_id, status, created_at DESC);
