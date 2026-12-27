-- Ads are approved separately from being manually activated by Admin.
-- Approval or a scheduled start date must never publish an ad by itself.
ALTER TABLE advertising_campaigns ADD COLUMN activated_at INTEGER;
