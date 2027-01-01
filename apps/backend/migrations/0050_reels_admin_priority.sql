-- Admin-controlled feed ranking weight for published Reels.
-- Higher values appear before newer lower-priority items.
ALTER TABLE reels ADD COLUMN admin_priority INTEGER NOT NULL DEFAULT 0
  CHECK (admin_priority BETWEEN 0 AND 100);
