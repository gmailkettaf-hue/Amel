-- Social interactions for the artisan portfolio, independent from service reviews and Reels.
-- Media bytes remain static/local until a storage lifecycle and provider are explicitly approved.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS artisan_portfolio_items (
  id TEXT PRIMARY KEY,
  artisan_id TEXT NOT NULL REFERENCES artisan_profiles(user_id) ON DELETE CASCADE,
  media_type TEXT NOT NULL CHECK (media_type IN ('image','video')),
  media_url TEXT NOT NULL CHECK (substr(media_url,1,10) = '/artisans/'),
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','hidden','deleted')),
  like_count INTEGER NOT NULL DEFAULT 0 CHECK (like_count >= 0),
  comment_count INTEGER NOT NULL DEFAULT 0 CHECK (comment_count >= 0),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_artisan_portfolio_public
  ON artisan_portfolio_items(artisan_id,status,position,created_at);

CREATE TABLE IF NOT EXISTS artisan_portfolio_likes (
  item_id TEXT NOT NULL REFERENCES artisan_portfolio_items(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(item_id,user_id)
);
CREATE INDEX IF NOT EXISTS idx_artisan_portfolio_likes_user
  ON artisan_portfolio_likes(user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS artisan_portfolio_comments (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES artisan_portfolio_items(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 1000),
  status TEXT NOT NULL DEFAULT 'visible' CHECK(status IN ('visible','hidden','deleted')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_artisan_portfolio_comments_visible
  ON artisan_portfolio_comments(item_id,status,created_at DESC);

CREATE TABLE IF NOT EXISTS artisan_portfolio_moderation_audit (
  id TEXT PRIMARY KEY,
  comment_id TEXT NOT NULL REFERENCES artisan_portfolio_comments(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK(action IN ('hide','restore','delete')),
  reason TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_artisan_portfolio_moderation_audit
  ON artisan_portfolio_moderation_audit(comment_id,created_at DESC);

-- Seed the 15 supplied portfolio images and the supplied portfolio video for the first profile.
INSERT OR IGNORE INTO artisan_portfolio_items(id,artisan_id,media_type,media_url,position,status,created_at,updated_at) VALUES
('portfolio-310-001-01','directory-310-001','image','/artisans/artisan-001/63a4706d54bda.jpg',1,'active',1766750000000,1766750000000),
('portfolio-310-001-02','directory-310-001','image','/artisans/artisan-001/930baa9d31d81a530e96edc9edf87422.jpg',2,'active',1766750000000,1766750000000),
('portfolio-310-001-03','directory-310-001','image','/artisans/artisan-001/images%20(1).jpeg',3,'active',1766750000000,1766750000000),
('portfolio-310-001-04','directory-310-001','image','/artisans/artisan-001/images%20(2).jpeg',4,'active',1766750000000,1766750000000),
('portfolio-310-001-05','directory-310-001','image','/artisans/artisan-001/images%20(3).jpeg',5,'active',1766750000000,1766750000000),
('portfolio-310-001-06','directory-310-001','image','/artisans/artisan-001/images%20(4).jpeg',6,'active',1766750000000,1766750000000),
('portfolio-310-001-07','directory-310-001','image','/artisans/artisan-001/images%20(5).jpeg',7,'active',1766750000000,1766750000000),
('portfolio-310-001-08','directory-310-001','image','/artisans/artisan-001/images%20(6).jpeg',8,'active',1766750000000,1766750000000),
('portfolio-310-001-09','directory-310-001','image','/artisans/artisan-001/images%20(7).jpeg',9,'active',1766750000000,1766750000000),
('portfolio-310-001-10','directory-310-001','image','/artisans/artisan-001/images%20(8).jpeg',10,'active',1766750000000,1766750000000),
('portfolio-310-001-11','directory-310-001','image','/artisans/artisan-001/images%20(9).jpeg',11,'active',1766750000000,1766750000000),
('portfolio-310-001-12','directory-310-001','image','/artisans/artisan-001/images%20(10).jpeg',12,'active',1766750000000,1766750000000),
('portfolio-310-001-13','directory-310-001','image','/artisans/artisan-001/images%20(11).jpeg',13,'active',1766750000000,1766750000000),
('portfolio-310-001-14','directory-310-001','image','/artisans/artisan-001/images.jpeg',14,'active',1766750000000,1766750000000),
('portfolio-310-001-15','directory-310-001','image','/artisans/artisan-001/%D8%AF%D9%87%D8%A7%D9%86%D8%A7%D8%AA-%D8%A8%D9%84%D8%A7%D8%B3%D8%AA%D9%8A%D9%83.webp',15,'active',1766750000000,1766750000000),
('portfolio-310-001-video-01','directory-310-001','video','/artisans/artisan-001/videos/AQPLAlfMlLVlj46TjSg6Jl6IpGN79gRMNTDXhS5dPrQWpD0ccafo3mW_9GqcNFjc6dmaL5AGZ5np3IMTh2OOExE1BDEkcZD6skEIGdTNYlaLdw.mp4',16,'active',1766750000000,1766750000000);
