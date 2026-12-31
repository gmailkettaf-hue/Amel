import { afterEach, describe, expect, it, vi } from "vitest";
import { logger, redact } from "./index";

afterEach(() => vi.restoreAllMocks());

describe("structured logging safety", () => {
  it("redacts sensitive nested fields and handles circular references", () => {
    const context: Record<string, unknown> = {
      user: { email: "private@example.test", displayName: "Test" },
      phone: "0555000000",
    };
    context.self = context;

    expect(redact(context)).toEqual({
      user: { email: "[REDACTED]", displayName: "Test" },
      phone: "[REDACTED]",
      self: "[Circular]",
    });
  });

  it("serializes bigint values without throwing", () => {
    const write = vi.spyOn(console, "log").mockImplementation(() => undefined);
    expect(() => logger.info("large counter", { count: 9007199254740993n })).not.toThrow();
    expect(write).toHaveBeenCalledWith(expect.stringContaining("9007199254740993"));
  });

  it("falls back safely when a context getter throws", () => {
    const write = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const context: Record<string, unknown> = Object.defineProperty({}, "unsafe", {
      enumerable: true,
      get() { throw new Error("context getter failed"); },
    });

    expect(() => logger.info("request completed", context)).not.toThrow();
    expect(write).toHaveBeenCalledWith(expect.stringContaining("[Unserializable log context]"));
  });
});
