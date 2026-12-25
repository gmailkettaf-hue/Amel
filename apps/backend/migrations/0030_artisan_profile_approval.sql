-- Artisan profiles created after this migration must be reviewed before public discovery.
-- Existing profiles remain approved to preserve current marketplace visibility.
PRAGMA foreign_keys = ON;

ALTER TABLE artisan_profiles
  ADD COLUMN approval_status TEXT NOT NULL DEFAULT 'approved'
  CHECK (approval_status IN ('pending', 'approved', 'rejected'));

ALTER TABLE artisan_profiles ADD COLUMN approval_reason TEXT;
ALTER TABLE artisan_profiles ADD COLUMN reviewed_at INTEGER;
ALTER TABLE artisan_profiles
  ADD COLUMN reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_artisans_approval_discovery
  ON artisan_profiles(approval_status, is_available, commune);

CREATE TABLE IF NOT EXISTS artisan_profile_review_history (
  id TEXT PRIMARY KEY,
  artisan_id TEXT NOT NULL REFERENCES artisan_profiles(user_id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL CHECK (to_status IN ('pending', 'approved', 'rejected')),
  reason TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_artisan_profile_review_history
  ON artisan_profile_review_history(artisan_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_user_roles_create_artisan_profile;
CREATE TRIGGER trg_user_roles_create_artisan_profile
AFTER INSERT ON user_roles
WHEN NEW.role = 'artisan'
BEGIN
  INSERT OR IGNORE INTO artisan_profiles (
    user_id, display_name, commune, approval_status, created_at, updated_at
  )
  SELECT
    users.id, users.display_name, 'غير محدد', 'pending', users.created_at, NEW.assigned_at
  FROM users
  WHERE users.id = NEW.user_id;
END;
