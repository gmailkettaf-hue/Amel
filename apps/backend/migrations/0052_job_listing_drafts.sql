PRAGMA foreign_keys = ON;
CREATE TABLE job_listing_drafts (
 id TEXT PRIMARY KEY,
 created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL CHECK (length(title) BETWEEN 3 AND 120),
 description TEXT NOT NULL CHECK (length(description) BETWEEN 10 AND 5000),
 occupation TEXT NOT NULL CHECK (length(occupation) BETWEEN 2 AND 100),
 requirements TEXT NOT NULL CHECK (length(requirements) BETWEEN 2 AND 2000),
 wilaya TEXT NOT NULL CHECK (length(wilaya) BETWEEN 2 AND 100),
 commune TEXT CHECK (commune IS NULL OR length(commune) BETWEEN 2 AND 100),
 work_arrangement TEXT NOT NULL CHECK (work_arrangement IN ('full_time','part_time','temporary','project')),
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE INDEX idx_job_listing_drafts_creator ON job_listing_drafts(created_by,updated_at DESC);
