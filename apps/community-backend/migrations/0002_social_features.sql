ALTER TABLE community_comments ADD COLUMN reply_to_id TEXT REFERENCES community_comments(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_community_comments_parent ON community_comments(post_id,reply_to_id,created_at);
CREATE TABLE IF NOT EXISTS community_notifications (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL,
 actor_id TEXT NOT NULL,
 type TEXT NOT NULL CHECK(type IN ('like','comment','reply')),
 post_id TEXT NOT NULL,
 comment_id TEXT,
 message TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 read_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_community_notifications_user ON community_notifications(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_notifications_unread ON community_notifications(user_id,read_at);
