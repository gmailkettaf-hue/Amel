export interface OutboxEvent {
  id: string;
  aggregateId: string;
  aggregateType: string;
  eventType: string;
  schemaVersion: number;
  partitionKey: string;
  payload: unknown;
  createdAt: number;
}
/** Returns a prepared statement; caller must compose it into D1Database.batch(). */
export function publishOutbox(db: D1Database, event: OutboxEvent): D1PreparedStatement {
  return db.prepare(
    "INSERT INTO _outbox (id, aggregate_id, aggregate_type, event_type, schema_version, partition_key, payload, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(event.id, event.aggregateId, event.aggregateType, event.eventType,
    event.schemaVersion, event.partitionKey, JSON.stringify(event.payload), event.createdAt);
}