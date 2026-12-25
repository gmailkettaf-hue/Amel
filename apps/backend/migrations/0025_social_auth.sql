-- Social sign-in is the only supported account-creation path.
-- The project is still pre-launch and has no user accounts to preserve.
PRAGMA defer_foreign_keys = ON;

CREATE TABLE users_new (
  id TEXT PRIMARY KEY,
  phone TEXT UNIQUE,
  display_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('pending_verification', 'active', 'suspended')),
  phone_verified_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  email TEXT
);

INSERT INTO users_new (
  id, phone, display_name, status, phone_verified_at, created_at, updated_at, email
)
SELECT
  id, phone, display_name, status, phone_verified_at, created_at, updated_at, email
FROM users;

-- The existing role trigger references users. Remove it before rebuilding the parent
-- table so SQLite cannot execute it while DROP TABLE cascades through user_roles.
DROP TRIGGER IF EXISTS trg_user_roles_create_artisan_profile;
DROP TABLE users;
ALTER TABLE users_new RENAME TO users;

-- Restore the artisan profile invariant against the rebuilt users table.
CREATE TRIGGER IF NOT EXISTS trg_user_roles_create_artisan_profile
AFTER INSERT ON user_roles
WHEN NEW.role = 'artisan'
BEGIN
  INSERT OR IGNORE INTO artisan_profiles (
    user_id, display_name, commune, created_at, updated_at
  )
  SELECT
    users.id, users.display_name, 'غير محدد', users.created_at, NEW.assigned_at
  FROM users
  WHERE users.id = NEW.user_id;
END;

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
