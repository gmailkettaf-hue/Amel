export interface OrganizationInvoiceLineInput {
  id: string;
  description: string;
  quantityMilli: number;
  unitPriceMinor: number;
  lineTotal: number;
}

export function organizationInvoiceStatements(
  db: D1Database,
  input: {
    id: string;
    organizationId: string;
    invoiceNumber: string;
    currency: "DZD" | "EUR" | "USD";
    subtotal: number;
    taxBasisPoints: number;
    tax: number;
    total: number;
    dueAt: number | null;
    createdBy: string;
    now: number;
    lines: OrganizationInvoiceLineInput[];
  },
): D1PreparedStatement[] {
  return [
    db.prepare(`INSERT INTO organization_invoices
      (id,organization_id,invoice_number,status,currency,subtotal_minor,tax_basis_points,tax_minor,total_minor,due_at,issued_at,created_by,created_at,updated_at)
      VALUES(?,?,?,'draft',?,?,?,?,?,?,NULL,?,?,?)`)
      .bind(input.id,input.organizationId,input.invoiceNumber,input.currency,input.subtotal,
        input.taxBasisPoints,input.tax,input.total,input.dueAt,input.createdBy,input.now,input.now),
    ...input.lines.map(line => db.prepare(`INSERT INTO organization_invoice_lines
      (id,organization_id,invoice_id,description,quantity_milli,unit_price_minor,line_total_minor)
      VALUES(?,?,?,?,?,?,?)`).bind(line.id,input.organizationId,input.id,line.description,
        line.quantityMilli,line.unitPriceMinor,line.lineTotal)),
  ];
}

export async function insertOrganizationInvoice(
  db: D1Database,
  input: Parameters<typeof organizationInvoiceStatements>[1],
) {
  await db.batch(organizationInvoiceStatements(db,input));
}
