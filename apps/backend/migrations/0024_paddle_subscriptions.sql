-- Paddle is used only for artisan plan subscriptions, never for customer service payments.
CREATE TABLE IF NOT EXISTS artisan_subscriptions (
  paddle_subscription_id TEXT PRIMARY KEY,
  artisan_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  paddle_customer_id TEXT,
  paddle_price_id TEXT NOT NULL,
  plan TEXT NOT NULL CHECK (plan IN ('professional', 'premium')),
  status TEXT NOT NULL CHECK (status IN ('active', 'trialing', 'past_due', 'paused', 'canceled', 'incomplete')),
  currency_code TEXT NOT NULL DEFAULT 'USD',
  unit_amount TEXT NOT NULL,
  billing_interval TEXT NOT NULL DEFAULT 'month',
  billing_frequency INTEGER NOT NULL DEFAULT 1,
  current_period_starts_at TEXT,
  current_period_ends_at TEXT,
  scheduled_change_action TEXT,
  scheduled_change_effective_at TEXT,
  last_event_occurred_at TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_artisan_subscriptions_artisan_status
  ON artisan_subscriptions(artisan_id, status, updated_at);

CREATE TABLE IF NOT EXISTS paddle_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  paddle_subscription_id TEXT,
  occurred_at TEXT NOT NULL,
  received_at INTEGER NOT NULL,
  processed_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_paddle_webhook_events_subscription
  ON paddle_webhook_events(paddle_subscription_id, occurred_at);
