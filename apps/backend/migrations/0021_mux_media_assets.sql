-- Mux-backed media records for AMAL Reels. Video bytes remain hosted by Mux.
CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider = 'mux'),
  provider_upload_id TEXT NOT NULL UNIQUE,
  provider_asset_id TEXT UNIQUE,
  playback_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('waiting','processing','ready','errored','cancelled','timed_out')),
  error_message TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_media_assets_owner ON media_assets(owner_id, created_at DESC);
