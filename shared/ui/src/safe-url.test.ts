import { describe, expect, it } from "vitest";
import { safeHttpUrl, safeMediaUrl } from "./safe-url";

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
    expect(safeHttpUrl(42 as unknown as string)).toBeUndefined();
  });
  it("rejects URLs containing embedded credentials", () => {
    expect(safeHttpUrl("https://user:password@example.com/")).toBeUndefined();
    expect(safeHttpUrl("https://example.com/" + String.fromCharCode(10) + "path")).toBeUndefined();
    expect(safeHttpUrl("https://example.com/" + String.fromCharCode(0) + "path")).toBeUndefined();
  });
});

describe("safeMediaUrl", () => {
  it("accepts absolute HTTP(S) URLs and safe root-relative media paths", () => {
    expect(safeMediaUrl("https://cdn.example.com/reel.mp4")).toBe("https://cdn.example.com/reel.mp4");
    expect(safeMediaUrl("/api/v1/reels/media/01JABC")).toBe("/api/v1/reels/media/01JABC");
    expect(safeMediaUrl("/media/photo.webp?width=640")).toBe("/media/photo.webp?width=640");
  });

  it("rejects protocol-relative, non-root-relative, and backslash paths", () => {
    expect(safeMediaUrl("//evil.example/image.svg")).toBeUndefined();
    expect(safeMediaUrl("media/photo.webp")).toBeUndefined();
    expect(safeMediaUrl("\\\\evil.example\\image.svg")).toBeUndefined();
  });

  it("rejects traversal, malformed encoding, and control characters", () => {
    expect(safeMediaUrl("/media/../private.webp")).toBeUndefined();
    expect(safeMediaUrl("/media/%2e%2e/private.webp")).toBeUndefined();
    expect(safeMediaUrl("/media/%252e%252e/private.webp")).toBeUndefined();
    expect(safeMediaUrl("/media/%252f%252fprivate.webp")).toBeUndefined();
    expect(safeMediaUrl("/media/%E0%A4%A")).toBeUndefined();
    expect(safeMediaUrl("/media/%5c%5cprivate.webp")).toBeUndefined();
    expect(safeMediaUrl("/media/%00photo.webp")).toBeUndefined();
    expect(safeMediaUrl("/media/\u0000photo.webp")).toBeUndefined();
    expect(safeMediaUrl(undefined)).toBeUndefined();
    expect(safeMediaUrl(42 as unknown as string)).toBeUndefined();
  });
});
