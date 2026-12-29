-- First tenant-owned business workspace records. Every query must scope by organization_id.
CREATE TABLE IF NOT EXISTS organization_work_orders (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  reference TEXT NOT NULL,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 3 AND 180),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 10000),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','completed','cancelled')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  assigned_to_user_id TEXT REFERENCES users(id),
  created_by TEXT NOT NULL REFERENCES users(id),
  due_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (organization_id, id),
  UNIQUE (organization_id, reference)
);
CREATE INDEX IF NOT EXISTS idx_org_work_orders_tenant_status
  ON organization_work_orders(organization_id,status,updated_at DESC);

CREATE TABLE IF NOT EXISTS organization_work_order_comments (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  work_order_id TEXT NOT NULL,
  author_user_id TEXT NOT NULL,
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 5000),
  created_at INTEGER NOT NULL,
  FOREIGN KEY (organization_id,work_order_id)
    REFERENCES organization_work_orders(organization_id,id) ON DELETE CASCADE,
  FOREIGN KEY (author_user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_org_work_order_comments_tenant_order
  ON organization_work_order_comments(organization_id,work_order_id,created_at);

CREATE TABLE IF NOT EXISTS organization_invoices (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  invoice_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','issued','void')),
  currency TEXT NOT NULL DEFAULT 'DZD' CHECK (currency IN ('DZD','EUR','USD')),
  subtotal_minor INTEGER NOT NULL CHECK (subtotal_minor BETWEEN 0 AND 100000000000000),
  tax_basis_points INTEGER NOT NULL DEFAULT 0 CHECK (tax_basis_points BETWEEN 0 AND 10000),
  tax_minor INTEGER NOT NULL CHECK (tax_minor BETWEEN 0 AND 100000000000000),
  total_minor INTEGER NOT NULL CHECK (total_minor BETWEEN 0 AND 100000000000000),
  due_at INTEGER,
  issued_at INTEGER,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (organization_id,id),
  UNIQUE (organization_id,invoice_number)
);
CREATE INDEX IF NOT EXISTS idx_org_invoices_tenant_status
  ON organization_invoices(organization_id,status,created_at DESC);

CREATE TABLE IF NOT EXISTS organization_invoice_lines (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  invoice_id TEXT NOT NULL,
  description TEXT NOT NULL CHECK (length(description) BETWEEN 1 AND 240),
  quantity_milli INTEGER NOT NULL CHECK (quantity_milli BETWEEN 1 AND 10000000),
  unit_price_minor INTEGER NOT NULL CHECK (unit_price_minor BETWEEN 0 AND 1000000000),
  line_total_minor INTEGER NOT NULL CHECK (line_total_minor BETWEEN 0 AND 10000000000000),
  FOREIGN KEY (organization_id,invoice_id)
    REFERENCES organization_invoices(organization_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_org_invoice_lines_tenant_invoice
  ON organization_invoice_lines(organization_id,invoice_id);

CREATE TRIGGER IF NOT EXISTS trg_org_invoice_issued_immutable
BEFORE UPDATE ON organization_invoices
WHEN OLD.status IN ('issued','void') AND (
  NEW.invoice_number <> OLD.invoice_number OR NEW.currency <> OLD.currency OR
  NEW.subtotal_minor <> OLD.subtotal_minor OR NEW.tax_basis_points <> OLD.tax_basis_points OR
  NEW.tax_minor <> OLD.tax_minor OR NEW.total_minor <> OLD.total_minor OR
  NEW.due_at IS NOT OLD.due_at OR NEW.created_by <> OLD.created_by
)
BEGIN
  SELECT RAISE(ABORT, 'issued invoice financial fields are immutable');
END;
CREATE TRIGGER IF NOT EXISTS trg_org_invoice_lines_final_immutable
BEFORE INSERT ON organization_invoice_lines
WHEN EXISTS (SELECT 1 FROM organization_invoices i
  WHERE i.organization_id=NEW.organization_id AND i.id=NEW.invoice_id AND i.status IN ('issued','void'))
BEGIN
  SELECT RAISE(ABORT, 'issued invoice lines are immutable');
END;
CREATE TRIGGER IF NOT EXISTS trg_org_invoice_lines_no_update_final
BEFORE UPDATE ON organization_invoice_lines
WHEN EXISTS (SELECT 1 FROM organization_invoices i
  WHERE i.organization_id=OLD.organization_id AND i.id=OLD.invoice_id AND i.status IN ('issued','void'))
BEGIN
  SELECT RAISE(ABORT, 'final invoice lines are immutable');
END;
CREATE TRIGGER IF NOT EXISTS trg_org_invoice_lines_no_delete_final
BEFORE DELETE ON organization_invoice_lines
WHEN EXISTS (SELECT 1 FROM organization_invoices i
  WHERE i.organization_id=OLD.organization_id AND i.id=OLD.invoice_id AND i.status IN ('issued','void'))
BEGIN
  SELECT RAISE(ABORT, 'final invoice lines are immutable');
END;

CREATE TRIGGER IF NOT EXISTS trg_org_invoice_status_transition
BEFORE UPDATE ON organization_invoices
WHEN NOT (
  OLD.status = NEW.status OR
  (OLD.status = 'draft' AND NEW.status IN ('issued','void')) OR
  (OLD.status = 'issued' AND NEW.status = 'void')
)
BEGIN
  SELECT RAISE(ABORT, 'invalid organization invoice status transition');
END;

CREATE TRIGGER IF NOT EXISTS trg_org_invoice_issued_at_immutable
BEFORE UPDATE ON organization_invoices
WHEN OLD.status IN ('issued','void') AND NEW.issued_at IS NOT OLD.issued_at
BEGIN
  SELECT RAISE(ABORT, 'issued invoice timestamp is immutable');
END;
CREATE TRIGGER IF NOT EXISTS trg_org_invoice_no_delete_final
BEFORE DELETE ON organization_invoices
WHEN OLD.status IN ('issued','void')
BEGIN
  SELECT RAISE(ABORT, 'finalized invoices cannot be deleted');
END;

CREATE TRIGGER IF NOT EXISTS trg_org_work_order_assignee_validate_insert
BEFORE INSERT ON organization_work_orders
WHEN NEW.assigned_to_user_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM organization_memberships m
  WHERE m.organization_id=NEW.organization_id AND m.user_id=NEW.assigned_to_user_id AND m.status='active'
)
BEGIN
  SELECT RAISE(ABORT, 'work order assignee must be an active organization member');
END;
CREATE TRIGGER IF NOT EXISTS trg_org_work_order_assignee_validate_update
BEFORE UPDATE OF organization_id,assigned_to_user_id ON organization_work_orders
WHEN NEW.assigned_to_user_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM organization_memberships m
  WHERE m.organization_id=NEW.organization_id AND m.user_id=NEW.assigned_to_user_id AND m.status='active'
)
BEGIN
  SELECT RAISE(ABORT, 'work order assignee must be an active organization member');
END;
CREATE TRIGGER IF NOT EXISTS trg_org_membership_removal_unassign_work
AFTER DELETE ON organization_memberships
BEGIN
  UPDATE organization_work_orders
  SET assigned_to_user_id=NULL,updated_at=(unixepoch()*1000)
  WHERE organization_id=OLD.organization_id AND assigned_to_user_id=OLD.user_id;
END;

CREATE TRIGGER IF NOT EXISTS trg_org_membership_suspension_unassign_work
AFTER UPDATE OF status ON organization_memberships
WHEN NEW.status <> 'active'
BEGIN
  UPDATE organization_work_orders
  SET assigned_to_user_id=NULL,updated_at=(unixepoch()*1000)
  WHERE organization_id=NEW.organization_id AND assigned_to_user_id=NEW.user_id;
END;
