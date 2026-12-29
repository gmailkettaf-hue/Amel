-- An organization has at most one active owner. Ownership transfer updates the old
-- owner before promoting the next active member within one D1 batch.
CREATE UNIQUE INDEX IF NOT EXISTS idx_org_single_active_owner
  ON organization_memberships(organization_id)
  WHERE role='owner' AND status='active';
