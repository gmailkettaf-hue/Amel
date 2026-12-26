CREATE TABLE IF NOT EXISTS firebase_auth_attempts (
  id TEXT PRIMARY KEY,
  firebase_uid TEXT NOT NULL,
  ip TEXT NOT NULL,
  attempted_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_firebase_auth_attempts_uid_time
  ON firebase_auth_attempts(firebase_uid, attempted_at);
CREATE INDEX IF NOT EXISTS idx_firebase_auth_attempts_ip_time
  ON firebase_auth_attempts(ip, attempted_at);
CREATE INDEX IF NOT EXISTS idx_firebase_auth_attempts_time
  ON firebase_auth_attempts(attempted_at);
