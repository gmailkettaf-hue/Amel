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
};

/** Prepare an audit insert for inclusion in the same D1 batch as the state change. */
export function prepareAuditEvent(db: D1Database, input: AuditEventInput): D1PreparedStatement {
  const metadata = redact(input.metadata ?? {});
  return db.prepare(`INSERT INTO audit_events
    (id,actor_user_id,action,target_type,target_id,request_id,metadata_json,created_at)
    VALUES(?,?,?,?,?,?,?,?)`).bind(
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
