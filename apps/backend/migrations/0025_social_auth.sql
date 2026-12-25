-- Social identity storage. The users.phone column is nullable in the
-- canonical fresh-install schema (0003_accounts.sql).
-- Existing databases created before that schema change must be migrated by
-- verified export/import into a newly provisioned D1 database. Do not rebuild
-- users in-place: D1 enforces ON DELETE CASCADE when a parent table is dropped.
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email
  ON users(email) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS user_identities (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('google', 'facebook')),
  provider_subject TEXT NOT NULL,
  email TEXT,
  created_at INTEGER NOT NULL,
  last_login_at INTEGER NOT NULL,
  UNIQUE(provider, provider_subject),
  UNIQUE(user_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_user_identities_user
  ON user_identities(user_id);
