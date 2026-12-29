-- Enforce audit-chain consistency at the database boundary, not only in application code.
CREATE TRIGGER IF NOT EXISTS trg_org_audit_events_validate_insert
BEFORE INSERT ON organization_audit_events
WHEN NOT EXISTS (
  SELECT 1 FROM organization_audit_heads h
  WHERE h.organization_id = NEW.organization_id
    AND h.sequence + 1 = NEW.sequence
    AND h.last_hash = NEW.previous_hash
)
BEGIN
  SELECT RAISE(ABORT, 'organization audit sequence conflict');
END;

CREATE TRIGGER IF NOT EXISTS trg_org_audit_events_advance_head
AFTER INSERT ON organization_audit_events
BEGIN
  UPDATE organization_audit_heads
  SET sequence = NEW.sequence, last_hash = NEW.event_hash, updated_at = NEW.occurred_at
  WHERE organization_id = NEW.organization_id
    AND sequence + 1 = NEW.sequence
    AND last_hash = NEW.previous_hash;
END;

CREATE TRIGGER IF NOT EXISTS trg_org_audit_heads_validate_update
BEFORE UPDATE ON organization_audit_heads
WHEN NOT (
  NEW.organization_id = OLD.organization_id
  AND NEW.sequence = OLD.sequence + 1
  AND EXISTS (
    SELECT 1 FROM organization_audit_events e
    WHERE e.organization_id = NEW.organization_id
      AND e.sequence = NEW.sequence
      AND e.previous_hash = OLD.last_hash
      AND e.event_hash = NEW.last_hash
  )
)
BEGIN
  SELECT RAISE(ABORT, 'organization audit head can only advance with a matching event');
END;

CREATE TRIGGER IF NOT EXISTS trg_org_audit_heads_no_delete
BEFORE DELETE ON organization_audit_heads
BEGIN
  SELECT RAISE(ABORT, 'organization audit heads cannot be deleted');
END;
