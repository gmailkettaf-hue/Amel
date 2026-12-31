import { describe, expect, it } from "vitest";
import { safeHttpUrl } from "./safe-url";

describe("safeHttpUrl", () => {
  it("normalizes absolute HTTP and HTTPS URLs", () => {
    expect(safeHttpUrl("https://example.com/path")).toBe("https://example.com/path");
    expect(safeHttpUrl("http://localhost:5173/")).toBe("http://localhost:5173/");
  });
  it("rejects executable, data, relative, and malformed URLs", () => {
    expect(safeHttpUrl("javascript:alert(1)")).toBeUndefined();
    expect(safeHttpUrl("data:image/svg+xml,anything")).toBeUndefined();
    expect(safeHttpUrl("/relative/path")).toBeUndefined();
    expect(safeHttpUrl("not a URL")).toBeUndefined();
    expect(safeHttpUrl(null)).toBeUndefined();
  });
  it("rejects URLs containing embedded credentials", () => {
    expect(safeHttpUrl("https://user:password@example.com/")).toBeUndefined();
  });
});
