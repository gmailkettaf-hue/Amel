-- Preserve the outbox partition key so failed events can be replayed safely.
ALTER TABLE _outbox_dlq ADD COLUMN partition_key TEXT;
CREATE INDEX IF NOT EXISTS idx_outbox_dlq_failed ON _outbox_dlq(failed_at DESC);
