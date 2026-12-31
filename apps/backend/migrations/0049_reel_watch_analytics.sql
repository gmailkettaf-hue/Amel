-- Server-timed, anonymous Reel watch sessions. No raw IP or account identifiers are stored.
CREATE TABLE IF NOT EXISTS reel_watch_sessions (
  session_id TEXT PRIMARY KEY,
  reel_id TEXT NOT NULL REFERENCES reels(id) ON DELETE CASCADE,
  started_at INTEGER NOT NULL,
  last_event_at INTEGER NOT NULL,
  last_current_time REAL NOT NULL DEFAULT 0,
  watched_seconds REAL NOT NULL DEFAULT 0,
  duration_seconds REAL NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0,1)),
  replay_count INTEGER NOT NULL DEFAULT 0 CHECK (replay_count >= 0)
);
CREATE INDEX IF NOT EXISTS idx_reel_watch_sessions_reel_started
  ON reel_watch_sessions(reel_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_reel_watch_sessions_started
  ON reel_watch_sessions(started_at);
