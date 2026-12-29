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
  if (value === null || typeof value !== "object") {
    const encoded = JSON.stringify(value);
    if (encoded === undefined) throw new TypeError("Audit payload contains an unsupported value");
    return encoded;
  }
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
  for (let attempt = 0; attempt < 20; attempt += 1) {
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
    try {
      await db.prepare(`INSERT INTO organization_audit_events
        (id, organization_id, sequence, actor_user_id, action, target_type, target_id,
         request_id, occurred_at, payload_json, previous_hash, event_hash)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(id, input.organizationId, sequence, input.actorUserId, input.action,
          input.targetType, input.targetId ?? null, input.requestId ?? null,
          occurredAt, payloadJson, previousHash, hash).run();
      return { id, sequence, hash, occurredAt };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/organization audit sequence conflict/i.test(message)) {
        const backoffMs = Math.min(5 * (2 ** attempt), 100);
        await new Promise(resolve => setTimeout(resolve, backoffMs));
        continue;
      }
      throw error;
    }
  }
  throw new ConflictError("Audit chain changed concurrently; retry the operation");
}

export async function runOrganizationMutationWithAudit(
  db: D1Database,
  mutations: () => D1PreparedStatement[],
  input: OrganizationAuditInput,
  options: { initialHead?: { sequence: number; last_hash: string } } = {},
) {
  const occurredAt = input.occurredAt ?? Date.now();
  const payloadJson = canonical(input.payload);
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const head = await db.prepare(
      "SELECT sequence, last_hash FROM organization_audit_heads WHERE organization_id = ?",
    ).bind(input.organizationId).first<{ sequence: number; last_hash: string }>();
    const currentHead = head ?? options.initialHead;
    if (!currentHead) throw new NotFoundError("Organization audit chain not found");
    const sequence = currentHead.sequence + 1;
    const previousHash = currentHead.last_hash;
    const event = {
      organizationId: input.organizationId, sequence, previousHash,
      actorUserId: input.actorUserId, action: input.action, targetType: input.targetType,
      targetId: input.targetId ?? null, requestId: input.requestId ?? null,
      occurredAt, payloadJson,
    };
    const hash = await eventHash(event);
    const id = ulid();
    const auditStatement = db.prepare(`INSERT INTO organization_audit_events
      (id, organization_id, sequence, actor_user_id, action, target_type, target_id,
       request_id, occurred_at, payload_json, previous_hash, event_hash)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, input.organizationId, sequence, input.actorUserId, input.action,
        input.targetType, input.targetId ?? null, input.requestId ?? null,
        occurredAt, payloadJson, previousHash, hash);
    try {
      // D1 batch is one transaction: the domain mutation rolls back if its
      // matching audit event cannot be appended.
      await db.batch([...mutations(), auditStatement]);
      return { id, sequence, hash, occurredAt };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/organization audit sequence conflict/i.test(message)) {
        const backoffMs = Math.min(5 * (2 ** attempt), 100);
        await new Promise(resolve => setTimeout(resolve, backoffMs));
        continue;
      }
      throw error;
    }
  }
  throw new ConflictError("Audit chain changed concurrently; retry the operation");
}

export async function verifyOrganizationAuditChain(db: D1Database, organizationId: string) {
  let previousHash = "GENESIS";
  let expectedSequence = 1;
  let checked = 0;
  while (true) {
    const rows = await db.prepare(`SELECT sequence, actor_user_id, action, target_type, target_id,
      request_id, occurred_at, payload_json, previous_hash, event_hash
      FROM organization_audit_events WHERE organization_id = ? AND sequence >= ?
      ORDER BY sequence LIMIT 500`)
      .bind(organizationId, expectedSequence).all<{
        sequence: number; actor_user_id: string | null; action: string; target_type: string;
        target_id: string | null; request_id: string | null; occurred_at: number;
        payload_json: string; previous_hash: string; event_hash: string;
      }>();
    for (const row of rows.results) {
      if (row.sequence !== expectedSequence || row.previous_hash !== previousHash) {
        return { valid: false, checked, reason: "sequence_or_link_mismatch" as const };
      }
      let payload: unknown;
      try { payload = JSON.parse(row.payload_json); } catch {
        return { valid: false, checked, reason: "invalid_payload" as const };
      }
      const computed = await eventHash({
        organizationId, sequence: row.sequence, previousHash: row.previous_hash,
        actorUserId: row.actor_user_id, action: row.action, targetType: row.target_type,
        targetId: row.target_id, requestId: row.request_id, occurredAt: row.occurred_at,
        payloadJson: canonical(payload),
      });
      if (computed !== row.event_hash) return { valid: false, checked, reason: "hash_mismatch" as const };
      previousHash = row.event_hash;
      expectedSequence += 1;
      checked += 1;
    }
    if (rows.results.length < 500) break;
  }
  const head = await db.prepare(
    "SELECT sequence, last_hash FROM organization_audit_heads WHERE organization_id = ?",
  ).bind(organizationId).first<{ sequence: number; last_hash: string }>();
  const valid = Boolean(head && head.sequence === checked && head.last_hash === previousHash);
  return { valid, checked, reason: valid ? null : "head_mismatch" as const };
}
