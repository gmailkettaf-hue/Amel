-- Server-issued, provider-scoped, short-lived and single-use social auth challenges.
CREATE TABLE IF NOT EXISTS social_auth_nonces (
  nonce_hash TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('google', 'facebook')),
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_social_auth_nonces_expiry
  ON social_auth_nonces(expires_at);
