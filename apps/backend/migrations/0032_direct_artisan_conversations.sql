-- Allow exactly one request-independent conversation for each customer/artisan pair.
-- Existing request-linked conversations remain unchanged and may coexist with this thread.
CREATE UNIQUE INDEX IF NOT EXISTS idx_conversations_direct_pair
  ON conversations(customer_id, artisan_id)
  WHERE request_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_conversations_direct_artisan
  ON conversations(artisan_id, last_message_at DESC)
  WHERE request_id IS NULL;
