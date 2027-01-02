PRAGMA foreign_keys = ON;
CREATE TABLE job_listings (
 id TEXT PRIMARY KEY,
 publisher_type TEXT NOT NULL CHECK (publisher_type IN ('artisan','organization','admin')),
 publisher_id TEXT NOT NULL,
 organization_id TEXT REFERENCES organizations(id) ON DELETE CASCADE,
 created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL CHECK (length(title) BETWEEN 3 AND 120),
 description TEXT NOT NULL CHECK (length(description) BETWEEN 10 AND 5000),
 occupation TEXT NOT NULL CHECK (length(occupation) BETWEEN 2 AND 100),
 requirements TEXT NOT NULL CHECK (length(requirements) BETWEEN 2 AND 2000),
 wilaya TEXT NOT NULL CHECK (length(wilaya) BETWEEN 2 AND 100),
 commune TEXT CHECK (commune IS NULL OR length(commune) BETWEEN 2 AND 100),
 work_arrangement TEXT NOT NULL CHECK (work_arrangement IN ('full_time','part_time','temporary','project')),
 status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','closed')),
 published_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
 CHECK (expires_at = published_at + 604800000),
 CHECK ((publisher_type='organization' AND organization_id IS NOT NULL AND publisher_id=organization_id)
 OR (publisher_type IN ('artisan','admin') AND organization_id IS NULL AND publisher_id=created_by))
);
CREATE INDEX idx_job_listings_public_feed ON job_listings(status,expires_at,published_at DESC);
CREATE INDEX idx_job_listings_occupation_location ON job_listings(occupation,wilaya,commune,status,published_at DESC);
CREATE INDEX idx_job_listings_publisher ON job_listings(publisher_type,publisher_id,published_at DESC);
CREATE INDEX idx_job_listings_creator ON job_listings(created_by,published_at DESC);
CREATE TABLE job_applications (
 id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES job_listings(id) ON DELETE CASCADE,
 candidate_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 cover_note TEXT CHECK (cover_note IS NULL OR length(cover_note)<=2000),
 status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','withdrawn')),
 created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, UNIQUE(job_id,candidate_user_id)
);
CREATE INDEX idx_job_applications_job ON job_applications(job_id,status,created_at DESC);
CREATE INDEX idx_job_applications_candidate ON job_applications(candidate_user_id,created_at DESC);
