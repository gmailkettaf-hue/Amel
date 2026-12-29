-- OIDC authorization transactions are short-lived, one-use and tenant-bound.
ALTER TABLE organization_oidc_providers ADD COLUMN client_secret_ciphertext TEXT;

CREATE TABLE IF NOT EXISTS organization_oidc_transactions (
  id TEXT PRIMARY KEY,
  state_hash TEXT NOT NULL UNIQUE,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  provider_id TEXT NOT NULL REFERENCES organization_oidc_providers(id) ON DELETE CASCADE,
  intent TEXT NOT NULL CHECK (intent IN ('login','link')),
  initiated_by_user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  nonce TEXT NOT NULL,
  code_verifier_ciphertext TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  created_at INTEGER NOT NULL,
  request_ip_hash TEXT NOT NULL,
  CHECK ((intent = 'link' AND initiated_by_user_id IS NOT NULL) OR
         (intent = 'login' AND initiated_by_user_id IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_org_oidc_transactions_expiry
  ON organization_oidc_transactions(expires_at, consumed_at);
CREATE INDEX IF NOT EXISTS idx_org_oidc_transactions_ip_window
  ON organization_oidc_transactions(request_ip_hash, created_at);
CREATE TRIGGER IF NOT EXISTS trg_org_oidc_transactions_no_reuse
BEFORE UPDATE ON organization_oidc_transactions
WHEN NOT (
  OLD.consumed_at IS NULL AND NEW.consumed_at IS NOT NULL
  AND NEW.id = OLD.id AND NEW.state_hash = OLD.state_hash
  AND NEW.organization_id = OLD.organization_id AND NEW.provider_id = OLD.provider_id
  AND NEW.intent = OLD.intent AND NEW.initiated_by_user_id IS OLD.initiated_by_user_id
  AND NEW.nonce = OLD.nonce AND NEW.code_verifier_ciphertext = OLD.code_verifier_ciphertext
  AND NEW.redirect_uri = OLD.redirect_uri AND NEW.expires_at = OLD.expires_at
  AND NEW.created_at = OLD.created_at
  AND NEW.request_ip_hash = OLD.request_ip_hash
)
BEGIN
  SELECT RAISE(ABORT, 'OIDC transaction is immutable except for one-time consumption');
END;
CREATE TRIGGER IF NOT EXISTS trg_org_oidc_transactions_protect_pending
BEFORE DELETE ON organization_oidc_transactions
WHEN OLD.consumed_at IS NULL AND OLD.expires_at > (unixepoch() * 1000)
BEGIN
  SELECT RAISE(ABORT, 'active OIDC transactions cannot be deleted');
END;
