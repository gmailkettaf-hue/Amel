import { ConflictError } from "@amal/errors";

const ULID_PATTERN = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/;
const TTL_MS = 24 * 60 * 60 * 1000;

export type IdempotencyReplay = { response: string; statusCode: number };

export async function findIdempotencyReplay(
  db: D1Database,
  input: { key: string; userId: string; module: string; payload: unknown; now?: number },
): Promise<IdempotencyReplay | null> {
  if (!ULID_PATTERN.test(input.key)) throw new ConflictError("A valid ULID Idempotency-Key is required");
  const scopedKey = `${input.userId}:${input.key}`;
  const record = await db.prepare(
    "SELECT module,response,status_code,expires_at FROM _idempotency WHERE key=?",
  ).bind(scopedKey).first<{ module: string; response: string; status_code: number; expires_at: number }>();
  if (!record) return null;
  if (record.expires_at <= (input.now ?? Date.now())) {
    await db.prepare("DELETE FROM _idempotency WHERE key=? AND expires_at<=?")
      .bind(scopedKey, input.now ?? Date.now()).run();
    return null;
  }
  const fingerprint = `${input.module}:${JSON.stringify(input.payload)}`;
  if (record.module !== fingerprint) {
    throw new ConflictError("Idempotency-Key was already used for a different operation or payload");
  }
  return { response: record.response, statusCode: record.status_code };
}

export function idempotencyInsert(
  db: D1Database,
  input: { key: string; userId: string; module: string; payload: unknown; response: unknown; statusCode: number; now?: number },
): D1PreparedStatement {
  const now = input.now ?? Date.now();
  return db.prepare(
    "INSERT INTO _idempotency(key,module,response,status_code,created_at,expires_at) VALUES(?,?,?,?,?,?)",
  ).bind(
    `${input.userId}:${input.key}`,
    `${input.module}:${JSON.stringify(input.payload)}`,
    JSON.stringify(input.response),
    input.statusCode,
    now,
    now + TTL_MS,
  );
}

export function readIdempotencyKey(header: string | undefined): string {
  if (!header || !ULID_PATTERN.test(header)) {
    throw new ConflictError("A valid ULID Idempotency-Key header is required");
  }
  return header;
}


/** Prepares an idempotency insert only when the immediately preceding D1 statement changed one row. */
export function idempotencyInsertIfChanged(
  db: D1Database,
  input: { key: string; userId: string; module: string; payload: unknown; response: unknown; statusCode: number; now?: number },
): D1PreparedStatement {
  const now = input.now ?? Date.now();
  return db.prepare(
    "INSERT INTO _idempotency(key,module,response,status_code,created_at,expires_at) SELECT ?,?,?,?,?,? WHERE changes() = 1",
  ).bind(
    `${input.userId}:${input.key}`,
    `${input.module}:${JSON.stringify(input.payload)}`,
    JSON.stringify(input.response),
    input.statusCode,
    now,
    now + TTL_MS,
  );
}
