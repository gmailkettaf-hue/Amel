import { describe, expect, it } from "vitest";
import { safeCoreAppUrl } from "./config";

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
