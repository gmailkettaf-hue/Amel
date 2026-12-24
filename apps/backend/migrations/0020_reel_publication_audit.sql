-- Audit administrator decisions on Reel publication review.
CREATE TABLE reel_publication_audit (
  id TEXT PRIMARY KEY,
  reel_id TEXT NOT NULL REFERENCES reels(id) ON DELETE RESTRICT,
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  from_status TEXT NOT NULL CHECK (from_status = 'pending_review'),
  to_status TEXT NOT NULL CHECK (to_status IN ('published','rejected')),
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_reel_publication_audit_reel ON reel_publication_audit(reel_id, created_at DESC);
CREATE INDEX idx_reel_publication_audit_actor ON reel_publication_audit(actor_id, created_at DESC);
