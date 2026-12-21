export { registerRequestRoutes } from "./requests.routes";
export async function getRequestForQuote(db: D1Database, requestId: string) {
  return db.prepare("SELECT id, customer_id, status FROM service_requests WHERE id = ?").bind(requestId)
    .first<{ id: string; customer_id: string; status: string }>();
}
