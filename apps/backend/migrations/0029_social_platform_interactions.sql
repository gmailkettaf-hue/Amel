-- Additive social-platform interactions. Kept in source; production application is a separate approval gate.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS customer_favorites (
  customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  artisan_id TEXT NOT NULL REFERENCES artisan_profiles(user_id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (customer_id, artisan_id),
  CHECK (customer_id <> artisan_id)
);
CREATE INDEX IF NOT EXISTS idx_customer_favorites_artisan
  ON customer_favorites(artisan_id, created_at DESC);

CREATE TABLE IF NOT EXISTS conversation_hidden (
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hidden_at INTEGER NOT NULL,
  PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_conversation_hidden_user
  ON conversation_hidden(user_id, hidden_at DESC);

CREATE TABLE IF NOT EXISTS support_cases (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL CHECK (length(subject) BETWEEN 4 AND 120),
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'pending_customer', 'pending_support', 'resolved', 'closed')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  closed_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_support_cases_owner
  ON support_cases(owner_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_cases_status
  ON support_cases(status, updated_at DESC);

CREATE TABLE IF NOT EXISTS support_case_messages (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES support_cases(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_support_case_messages_history
  ON support_case_messages(case_id, created_at ASC);

CREATE TABLE IF NOT EXISTS support_case_status_history (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES support_cases(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_support_case_status_history_case
  ON support_case_status_history(case_id, created_at ASC);
