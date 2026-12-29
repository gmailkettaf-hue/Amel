import { describe, expect, it } from "vitest";
import { normalizeRequestId } from "./request-id";

describe("Community request IDs", () => {
  it("preserves a safe client request ID", () => {
    expect(normalizeRequestId("community-feed-42")).toBe("community-feed-42");
  });

  it("replaces invalid and oversized values", () => {
    expect(normalizeRequestId("invalid request")).toMatch(/^[0-9a-f-]{36}$/i);
    expect(normalizeRequestId("x".repeat(81))).toMatch(/^[0-9a-f-]{36}$/i);
    expect(normalizeRequestId()).toMatch(/^[0-9a-f-]{36}$/i);
  });
});
