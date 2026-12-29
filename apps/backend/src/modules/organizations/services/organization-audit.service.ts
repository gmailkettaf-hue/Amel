import { ConflictError, NotFoundError } from "@amal/errors";
import { ulid } from "ulid";

export interface OrganizationAuditInput {
  organizationId: string;
  actorUserId: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  requestId?: string | null;
  occurredAt?: number;
  payload: Record<string, unknown>;
}

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonical(record[key])}`).join(",")}}`;
}

async function digest(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

async function eventHash(input: {
  organizationId: string; sequence: number; previousHash: string;
  actorUserId: string | null; action: string; targetType: string;
  targetId: string | null; requestId: string | null; occurredAt: number; payloadJson: string;
}): Promise<string> {
  return digest(canonical(input));
}

export async function appendOrganizationAuditEvent(db: D1Database, input: OrganizationAuditInput) {
  const occurredAt = input.occurredAt ?? Date.now();
  const payloadJson = canonical(input.payload);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const head = await db.prepare(
      "SELECT sequence, last_hash FROM organization_audit_heads WHERE organization_id = ?",
    ).bind(input.organizationId).first<{ sequence: number; last_hash: string }>();
    if (!head) throw new NotFoundError("Organization audit chain not found");
    const sequence = head.sequence + 1;
    const previousHash = head.last_hash;
    const event = {
      organizationId: input.organizationId, sequence, previousHash,
      actorUserId: input.actorUserId, action: input.action, targetType: input.targetType,
      targetId: input.targetId ?? null, requestId: input.requestId ?? null,
      occurredAt, payloadJson,
    };
    const hash = await eventHash(event);
    const id = ulid();
    const results = await db.batch([
      db.prepare(`UPDATE organization_audit_heads
        SET sequence = ?, last_hash = ?, updated_at = ?
        WHERE organization_id = ? AND sequence = ? AND last_hash = ?`)
        .bind(sequence, hash, occurredAt, input.organizationId, head.sequence, previousHash),
      db.prepare(`INSERT INTO organization_audit_events
        (id, organization_id, sequence, actor_user_id, action, target_type, target_id,
         request_id, occurred_at, payload_json, previous_hash, event_hash)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() = 1`)
        .bind(id, input.organizationId, sequence, input.actorUserId, input.action,
          input.targetType, input.targetId ?? null, input.requestId ?? null,
          occurredAt, payloadJson, previousHash, hash),
    ]);
    if ((results[0]?.meta.changes ?? 0) === 1 && (results[1]?.meta.changes ?? 0) === 1) {
      return { id, sequence, hash, occurredAt };
    }
  }
  throw new ConflictError("Audit chain changed concurrently; retry the operation");
}

export async function verifyOrganizationAuditChain(db: D1Database, organizationId: string) {
  const rows = await db.prepare(`SELECT sequence, actor_user_id, action, target_type, target_id,
    request_id, occurred_at, payload_json, previous_hash, event_hash
    FROM organization_audit_events WHERE organization_id = ? ORDER BY sequence`)
    .bind(organizationId).all<{
      sequence: number; actor_user_id: string | null; action: string; target_type: string;
      target_id: string | null; request_id: string | null; occurred_at: number;
      payload_json: string; previous_hash: string; event_hash: string;
    }>();
  let previousHash = "GENESIS";
  let expectedSequence = 1;
  for (const row of rows.results) {
    if (row.sequence !== expectedSequence || row.previous_hash !== previousHash) {
      return { valid: false, checked: expectedSequence - 1, reason: "sequence_or_link_mismatch" as const };
    }
    let payload: unknown;
    try { payload = JSON.parse(row.payload_json); } catch {
      return { valid: false, checked: expectedSequence - 1, reason: "invalid_payload" as const };
    }
    const computed = await eventHash({
      organizationId, sequence: row.sequence, previousHash: row.previous_hash,
      actorUserId: row.actor_user_id, action: row.action, targetType: row.target_type,
      targetId: row.target_id, requestId: row.request_id, occurredAt: row.occurred_at,
      payloadJson: canonical(payload),
    });
    if (computed !== row.event_hash) {
      return { valid: false, checked: expectedSequence - 1, reason: "hash_mismatch" as const };
    }
    previousHash = row.event_hash;
    expectedSequence += 1;
  }
  const head = await db.prepare(
    "SELECT sequence, last_hash FROM organization_audit_heads WHERE organization_id = ?",
  ).bind(organizationId).first<{ sequence: number; last_hash: string }>();
  return {
    valid: Boolean(head && head.sequence === rows.results.length && head.last_hash === previousHash),
    checked: rows.results.length,
    reason: head && head.sequence === rows.results.length && head.last_hash === previousHash
      ? null : "head_mismatch" as const,
  };
}
