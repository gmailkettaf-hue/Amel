-- Enterprise foundation: organization tenancy, federated identity metadata and tamper-evident audit.
-- Existing marketplace records intentionally remain global until each domain is migrated
-- with an explicit tenant ownership and backfill policy. This migration alone does NOT
-- establish end-to-end tenant isolation.

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS organization_memberships (
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner','admin','manager','member','auditor')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('invited','active','suspended')),
  invited_by TEXT REFERENCES users(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (organization_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_org_memberships_user_status
  ON organization_memberships(user_id, status, organization_id);

-- Plaintext provider secrets must never be stored in this table. Only authenticated
-- ciphertext is added by a later migration; the encryption key remains a deployment secret.
-- Provider is disabled by default.
CREATE TABLE IF NOT EXISTS organization_oidc_providers (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  issuer TEXT NOT NULL,
  client_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  scopes TEXT NOT NULL DEFAULT 'openid profile email',
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (organization_id, issuer)
);
CREATE TABLE IF NOT EXISTS external_identities (
  issuer TEXT NOT NULL,
  subject TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT,
  email_verified INTEGER NOT NULL DEFAULT 0 CHECK (email_verified IN (0,1)),
  linked_at INTEGER NOT NULL,
  last_authenticated_at INTEGER,
  PRIMARY KEY (issuer, subject)
);
CREATE INDEX IF NOT EXISTS idx_external_identities_user
  ON external_identities(user_id, issuer);

CREATE TABLE IF NOT EXISTS organization_audit_heads (
  organization_id TEXT PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  sequence INTEGER NOT NULL DEFAULT 0,
  last_hash TEXT NOT NULL DEFAULT 'GENESIS',
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS organization_audit_events (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  sequence INTEGER NOT NULL,
  actor_user_id TEXT, -- immutable actor identifier; do not cascade user deletion into audit history
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  request_id TEXT,
  occurred_at INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  previous_hash TEXT NOT NULL,
  event_hash TEXT NOT NULL,
  UNIQUE (organization_id, sequence),
  UNIQUE (organization_id, event_hash)
);
CREATE INDEX IF NOT EXISTS idx_org_audit_events_timeline
  ON organization_audit_events(organization_id, occurred_at DESC);

CREATE TRIGGER IF NOT EXISTS trg_organizations_create_audit_head
AFTER INSERT ON organizations
BEGIN
  INSERT INTO organization_audit_heads(organization_id, sequence, last_hash, updated_at)
  VALUES (NEW.id, 0, 'GENESIS', NEW.created_at);
END;

CREATE TRIGGER IF NOT EXISTS trg_org_audit_events_no_update
BEFORE UPDATE ON organization_audit_events
BEGIN
  SELECT RAISE(ABORT, 'organization audit events are append-only');
END;
CREATE TRIGGER IF NOT EXISTS trg_org_audit_events_no_delete
BEFORE DELETE ON organization_audit_events
BEGIN
  SELECT RAISE(ABORT, 'organization audit events are append-only');
END;
