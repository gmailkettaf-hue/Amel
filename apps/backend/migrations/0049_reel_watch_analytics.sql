-- Server-timed anonymous Reel playback sessions. Store only a short-lived hash of visitor network metadata.
CREATE TABLE IF NOT EXISTS reel_watch_sessions (
  session_id TEXT PRIMARY KEY,
  reel_id TEXT NOT NULL REFERENCES reels(id) ON DELETE CASCADE,
  visitor_hash TEXT NOT NULL,
  visitor_window INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  last_event_at INTEGER NOT NULL,
  last_current_time REAL NOT NULL DEFAULT 0,
  watched_seconds REAL NOT NULL DEFAULT 0,
  duration_seconds REAL NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0,1)),
  replay_count INTEGER NOT NULL DEFAULT 0 CHECK (replay_count >= 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reel_watch_sessions_visitor_window
  ON reel_watch_sessions(reel_id, visitor_hash, visitor_window);
CREATE INDEX IF NOT EXISTS idx_reel_watch_sessions_reel_started
  ON reel_watch_sessions(reel_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_reel_watch_sessions_started
  ON reel_watch_sessions(started_at);
