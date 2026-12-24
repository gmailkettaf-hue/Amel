ALTER TABLE advertising_events ADD COLUMN event_nonce TEXT;
UPDATE advertising_events SET event_nonce = id WHERE event_nonce IS NULL;
CREATE UNIQUE INDEX idx_advertising_events_nonce ON advertising_events(event_nonce);

CREATE TABLE advertising_event_rate_limits (
  ip_hash TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  event_count INTEGER NOT NULL CHECK(event_count >= 0),
  PRIMARY KEY(ip_hash, window_start)
);
CREATE INDEX idx_advertising_event_rate_limits_window ON advertising_event_rate_limits(window_start);
