CREATE TABLE IF NOT EXISTS owner_bootstrap_lock (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  owner_user_id TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS owner_bootstrap_audit (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
