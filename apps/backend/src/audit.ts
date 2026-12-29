import { redact } from "@amal/logging";
import { ulid } from "ulid";

export type AuditEventInput = {
  actorUserId: string;
  action: string;
  targetType: string;
  targetId: string;
  requestId: string;
  metadata?: Record<string, unknown>;
  createdAt?: number;
  onlyIfPreviousChanged?: boolean;
};

/** Prepare an audit insert for inclusion in the same D1 batch as the state change. */
export function prepareAuditEvent(db: D1Database, input: AuditEventInput): D1PreparedStatement {
  const metadata = redact(input.metadata ?? {});
  const sql = input.onlyIfPreviousChanged
    ? `INSERT INTO audit_events (id,actor_user_id,action,target_type,target_id,request_id,metadata_json,created_at)
       SELECT ?,?,?,?,?,?,?,? WHERE changes() = 1`
    : `INSERT INTO audit_events (id,actor_user_id,action,target_type,target_id,request_id,metadata_json,created_at)
       VALUES(?,?,?,?,?,?,?,?)`;
  return db.prepare(sql).bind(
      ulid(),
      input.actorUserId,
      input.action,
      input.targetType,
      input.targetId,
      input.requestId,
      JSON.stringify(metadata),
      input.createdAt ?? Date.now(),
    );
}
