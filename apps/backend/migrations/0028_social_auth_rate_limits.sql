-- Store only hashed client/provider/action buckets, never raw client IP addresses.
-- Each bucket is a fixed 15-minute window and is incremented atomically by the Worker.
CREATE TABLE IF NOT EXISTS social_auth_rate_limits (
  bucket_key TEXT PRIMARY KEY,
  window_started_at INTEGER NOT NULL,
  request_count INTEGER NOT NULL CHECK (request_count > 0)
);

CREATE INDEX IF NOT EXISTS idx_social_auth_rate_limits_window
  ON social_auth_rate_limits(window_started_at);
