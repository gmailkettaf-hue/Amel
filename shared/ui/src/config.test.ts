import { describe, expect, it } from "vitest";
import { safeAmalAppUrl, safeCoreAppUrl } from "./config";

describe("safeCoreAppUrl", () => {
  it("accepts only canonical production and staging Core origins", () => {
    expect(safeCoreAppUrl("https://amal-core.pages.dev/", false)).toBe("https://amal-core.pages.dev/");
    expect(safeCoreAppUrl("https://staging.amal-core.pages.dev", false)).toBe("https://staging.amal-core.pages.dev/");
  });

  it("rejects external, insecure, non-default-port and path-bearing destinations", () => {
    expect(safeCoreAppUrl("https://evil.example/", false)).toBeUndefined();
    expect(safeCoreAppUrl("http://amal-core.pages.dev/", false)).toBeUndefined();
    expect(safeCoreAppUrl("https://amal-core.pages.dev:444/", false)).toBeUndefined();
    expect(safeCoreAppUrl("https://amal-core.pages.dev/customer", false)).toBeUndefined();
    expect(safeCoreAppUrl("https://amal-core.pages.dev/?returnTo=https://evil.example", false)).toBeUndefined();
  });

  it("allows local HTTP origins only during development", () => {
    expect(safeCoreAppUrl("http://localhost:5173/", true)).toBe("http://localhost:5173/");
    expect(safeCoreAppUrl("http://127.0.0.1:4176/", true)).toBe("http://127.0.0.1:4176/");
    expect(safeCoreAppUrl("http://localhost:5173/", false)).toBeUndefined();
    expect(safeCoreAppUrl("http://evil.example/", true)).toBeUndefined();
  });
});


describe("safeAmalAppUrl", () => {
  it("accepts canonical legacy origins and explicit paths on the unified Core origin", () => {
    expect(safeAmalAppUrl("https://amal-reels.pages.dev/", "reels", "https://amal-core.pages.dev/", false))
      .toBe("https://amal-reels.pages.dev/");
    expect(safeAmalAppUrl("https://amal-core.pages.dev/reels/", "reels", "https://amal-core.pages.dev/", false))
      .toBe("https://amal-core.pages.dev/reels/");
    expect(safeAmalAppUrl("https://staging.amal-core.pages.dev/customer/", "customer", "https://staging.amal-core.pages.dev/", false))
      .toBe("https://staging.amal-core.pages.dev/customer/");
  });

  it("rejects another workspace path, an untrusted origin, and URL injection", () => {
    expect(safeAmalAppUrl("https://amal-core.pages.dev/admin/", "reels", "https://amal-core.pages.dev/", false)).toBeUndefined();
    expect(safeAmalAppUrl("https://evil.example/reels/", "reels", "https://amal-core.pages.dev/", false)).toBeUndefined();
    expect(safeAmalAppUrl("https://amal-core.pages.dev/reels/?returnTo=https://evil.example", "reels", "https://amal-core.pages.dev/", false)).toBeUndefined();
  });

  it("accepts only the matching local workspace path during development", () => {
    expect(safeAmalAppUrl("http://127.0.0.1:4179/reels/", "reels", "http://127.0.0.1:4179/", true))
      .toBe("http://127.0.0.1:4179/reels/");
    expect(safeAmalAppUrl("http://127.0.0.1:4179/admin/", "reels", "http://127.0.0.1:4179/", true)).toBeUndefined();
    expect(safeAmalAppUrl("http://evil.example/reels/", "reels", "http://127.0.0.1:4179/", true)).toBeUndefined();
  });
});
