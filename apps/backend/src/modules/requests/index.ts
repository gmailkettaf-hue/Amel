export { registerRequestRoutes } from "./requests.routes";
export async function getRequestForQuote(db: D1Database, requestId: string) {
  return db.prepare("SELECT id, customer_id, status FROM service_requests WHERE id = ?").bind(requestId)
    .first<{ id: string; customer_id: string; status: string }>();
}
export function prepareRequestStatusUpdate(db: D1Database, requestId: string, quoteId: string, status: "accepted" | "quoted", now: number) {
  return db.prepare("UPDATE service_requests SET status=?,updated_at=? WHERE id=? AND status IN ('open','quoted') AND EXISTS (SELECT 1 FROM quotes WHERE id=? AND request_id=? AND status='pending')")
    .bind(status, now, requestId, quoteId, requestId);
}
