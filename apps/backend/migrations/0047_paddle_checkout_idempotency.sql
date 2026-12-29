-- Prevent duplicate artisan subscription checkouts and enforce per-artisan/IP request limits.
CREATE TABLE IF NOT EXISTS paddle_checkout_requests (
  id TEXT PRIMARY KEY,
  artisan_id TEXT NOT NULL,
  idempotency_key_hash TEXT NOT NULL,
  request_fingerprint TEXT NOT NULL,
  request_ip_hash TEXT NOT NULL,
  plan TEXT NOT NULL CHECK (plan IN ('professional', 'premium')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'created', 'failed')),
  transaction_id TEXT,
  checkout_url TEXT,
  provider_error_code TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  UNIQUE (artisan_id, idempotency_key_hash)
);

CREATE INDEX IF NOT EXISTS idx_paddle_checkout_artisan_window
  ON paddle_checkout_requests(artisan_id, created_at);

CREATE INDEX IF NOT EXISTS idx_paddle_checkout_ip_window
  ON paddle_checkout_requests(request_ip_hash, created_at);

CREATE INDEX IF NOT EXISTS idx_paddle_checkout_expiry
  ON paddle_checkout_requests(expires_at);

-- Signed but unprocessable provider events are quarantined and acknowledged so
-- Paddle does not retry permanent data/configuration mismatches indefinitely.
CREATE TABLE IF NOT EXISTS paddle_webhook_quarantine (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  reason TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  received_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_paddle_webhook_quarantine_received
  ON paddle_webhook_quarantine(received_at);
