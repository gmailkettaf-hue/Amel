import { describe, expect, it } from "vitest";
import { env } from "cloudflare:test";

describe("foundation D1 migrations", () => {
  it("creates the outbox, inbox, DLQ and idempotency tables", async () => {
    const result = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (?, ?, ?, ?) ORDER BY name",
    ).bind("_outbox", "_inbox", "_outbox_dlq", "_idempotency").all<{ name: string }>();

    expect(result.results.map(row => row.name)).toEqual([
      "_idempotency",
      "_inbox",
      "_outbox",
      "_outbox_dlq",
    ]);
  });

  it("enforces valid outbox and inbox states", async () => {
    await expect(env.DB.prepare(
      "INSERT INTO _outbox (id, aggregate_id, aggregate_type, event_type, partition_key, payload, created_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind("bad-status", "a1", "User", "Test.Event", "a1", "{}", Date.now(), "unknown").run()).rejects.toThrow();
  });
});
