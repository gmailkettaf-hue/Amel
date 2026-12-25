-- D1 cannot safely rebuild users while child tables reference it with ON DELETE CASCADE.
-- SQLite/D1's supported ALTER TABLE subset does not expose ALTER COLUMN for this runtime.
-- Update only the stored CREATE TABLE declaration, preserving the table and all rows.
-- Bump schema_version so SQLite reparses the modified schema on the next statement.
PRAGMA writable_schema = ON;

UPDATE sqlite_schema
SET sql = replace(sql, 'phone TEXT NOT NULL UNIQUE', 'phone TEXT UNIQUE')
WHERE type = 'table'
  AND name = 'users'
  AND instr(sql, 'phone TEXT NOT NULL UNIQUE') > 0;

PRAGMA schema_version = 999999;
PRAGMA writable_schema = OFF;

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
