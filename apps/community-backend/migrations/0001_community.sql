CREATE TABLE IF NOT EXISTS community_posts (
 id TEXT PRIMARY KEY, author_id TEXT NOT NULL, author_name TEXT NOT NULL, author_roles TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('post','question','service','advice','showcase')),
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 5000), media_urls TEXT NOT NULL DEFAULT '[]',
 status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('published','hidden','deleted')),
 created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_community_posts_feed ON community_posts(status,created_at DESC,id DESC);
CREATE TABLE IF NOT EXISTS community_comments (
 id TEXT PRIMARY KEY, post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
 author_id TEXT NOT NULL, author_name TEXT NOT NULL, body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 1500),
 created_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'published'
);
CREATE INDEX IF NOT EXISTS idx_community_comments_post ON community_comments(post_id,status,created_at,id);
CREATE TABLE IF NOT EXISTS community_reactions (
 post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE, user_id TEXT NOT NULL,
 created_at INTEGER NOT NULL, PRIMARY KEY(post_id,user_id)
);
CREATE TABLE IF NOT EXISTS community_reports (
 id TEXT PRIMARY KEY, post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
 reporter_id TEXT NOT NULL, reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created_at INTEGER NOT NULL,
 UNIQUE(post_id,reporter_id)
);
CREATE INDEX IF NOT EXISTS idx_community_reports_status ON community_reports(status,created_at);
