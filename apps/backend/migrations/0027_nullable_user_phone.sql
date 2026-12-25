-- Make the public phone field nullable on both legacy and fresh databases.
-- Rename instead of rebuilding users: dropping this parent table would cascade-delete
-- existing accounts, roles, sessions and other user-owned records in D1.
-- The legacy column preserves existing phone values and its original uniqueness constraint.
ALTER TABLE users RENAME COLUMN phone TO phone_legacy;
ALTER TABLE users ADD COLUMN phone TEXT;
UPDATE users SET phone = phone_legacy WHERE phone_legacy IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone
  ON users(phone) WHERE phone IS NOT NULL;
