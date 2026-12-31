import { ConflictError } from "@amal/errors";
import { z } from "zod";

const ULID_PATTERN = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/;
const TTL_MS = 24 * 60 * 60 * 1000;

export type IdempotencyReplay = { response: string; statusCode: number };

const idempotencyRecordSchema = z.object({
  module: z.string(),
  response: z.string(),
  status_code: z.number().int().min(200).max(599),
  expires_at: z.number().int().refine(Number.isSafeInteger),
});

export function parseIdempotencyReplay<T>(
  replay: IdempotencyReplay,
  schema: z.ZodType<T>,
  expectedStatusCode: number,
): T {
  if (replay.statusCode !== expectedStatusCode) {
    throw new ConflictError("Stored idempotency response status is invalid");
  }
  let value: unknown;
  try {
    value = JSON.parse(replay.response);
  } catch {
    throw new ConflictError("Stored idempotency response is invalid");
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new ConflictError("Stored idempotency response has an invalid shape");
  }
  return parsed.data;
}

export function assertIdempotencyReplayStatus(
  replay: IdempotencyReplay,
  expectedStatusCode: number,
): void {
  if (replay.statusCode !== expectedStatusCode || replay.response !== "null") {
    throw new ConflictError("Stored idempotency response is invalid");
  }
}

export async function findIdempotencyReplay(
  db: D1Database,
  input: { key: string; userId: string; module: string; payload: unknown; now?: number },
): Promise<IdempotencyReplay | null> {
  if (!ULID_PATTERN.test(input.key)) throw new ConflictError("A valid ULID Idempotency-Key is required");
  const scopedKey = `${input.userId}:${input.key}`;
  const rawRecord: unknown = await db.prepare(
    "SELECT module,response,status_code,expires_at FROM _idempotency WHERE key=?",
  ).bind(scopedKey).first();
  if (rawRecord === null) return null;
  const parsedRecord = idempotencyRecordSchema.safeParse(rawRecord);
  if (!parsedRecord.success) {
    throw new ConflictError("Stored idempotency record is invalid");
  }
  const record = parsedRecord.data;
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
