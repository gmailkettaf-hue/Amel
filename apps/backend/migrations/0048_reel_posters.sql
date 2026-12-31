-- Optional client-extracted Reel poster stored beside its private R2 video object.
ALTER TABLE r2_media_assets ADD COLUMN poster_object_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_r2_media_assets_poster_key ON r2_media_assets(poster_object_key) WHERE poster_object_key IS NOT NULL;
