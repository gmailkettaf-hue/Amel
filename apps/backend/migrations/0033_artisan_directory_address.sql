-- Preserve the precise directory address separately from the commune used for search filters.
ALTER TABLE artisan_profiles ADD COLUMN address_text TEXT;
