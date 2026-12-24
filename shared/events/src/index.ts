export interface OutboxEvent {
  id: string;
  aggregateId: string;
  aggregateType: string;
  eventType: string;
  schemaVersion: number;
  partitionKey: string;
  payload: unknown;
  metadata?: unknown;
  createdAt: number;
}

/** Prepares an outbox insert. The caller MUST include the returned statements in db.batch(). */
export function publishOutbox(db: D1Database, event: OutboxEvent): D1PreparedStatement[] {
  return [db.prepare(
    "INSERT INTO _outbox (id, aggregate_id, aggregate_type, event_type, schema_version, partition_key, payload, metadata, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).bind(
    event.id, event.aggregateId, event.aggregateType, event.eventType,
    event.schemaVersion, event.partitionKey, JSON.stringify(event.payload),
    event.metadata === undefined ? null : JSON.stringify(event.metadata), event.createdAt,
  )];
}

/** Prepares an outbox insert only when the immediately preceding D1 statement changed one row. */
export function publishOutboxIfChanged(db: D1Database, event: OutboxEvent): D1PreparedStatement[] {
  return [db.prepare(
    "INSERT INTO _outbox (id, aggregate_id, aggregate_type, event_type, schema_version, partition_key, payload, metadata, created_at) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() = 1",
  ).bind(
    event.id, event.aggregateId, event.aggregateType, event.eventType,
    event.schemaVersion, event.partitionKey, JSON.stringify(event.payload),
    event.metadata === undefined ? null : JSON.stringify(event.metadata), event.createdAt,
  )];
}

export interface DeadLetterOutboxRecord {
  id: string;
  aggregate_id: string;
  aggregate_type: string;
  event_type: string;
  schema_version: number;
  partition_key: string;
  payload: string;
  metadata: string | null;
}

/** Prepares an atomic replay insert for an existing dead-letter event. */
export function prepareOutboxReplay(
  db: D1Database,
  event: DeadLetterOutboxRecord,
  now: number,
): D1PreparedStatement {
  return db.prepare(`
    INSERT INTO _outbox
      (id,aggregate_id,aggregate_type,event_type,schema_version,partition_key,payload,metadata,created_at,status,attempts,last_error)
    SELECT ?,?,?,?,?,?,?,?,?,'pending',0,NULL
    WHERE NOT EXISTS (SELECT 1 FROM _outbox WHERE id=?)
  `).bind(
    event.id,event.aggregate_id,event.aggregate_type,event.event_type,event.schema_version,
    event.partition_key,event.payload,event.metadata,now,event.id,
  );
}
