import { API_BASE } from "@amal/ui";
import { describe, expect, it } from "vitest";

import { resolveReelMediaUrl } from "./ReelFeed";

describe("resolveReelMediaUrl", () => {
  it("accepts absolute HTTP and HTTPS media URLs", () => {
    expect(resolveReelMediaUrl("https://cdn.example/video.mp4")).toBe("https://cdn.example/video.mp4");
    expect(resolveReelMediaUrl("http://cdn.example/video.mp4")).toBe("http://cdn.example/video.mp4");
  });

  it("resolves only root-relative API media paths", () => {
    expect(resolveReelMediaUrl("/api/v1/reels/media/abc")).toBe(`${API_BASE}/api/v1/reels/media/abc`);
  });

  it("rejects protocol-relative, script, and malformed media paths", () => {
    expect(resolveReelMediaUrl("//evil.example/video.mp4")).toBeUndefined();
    expect(resolveReelMediaUrl("javascript:alert(1)")).toBeUndefined();
    expect(resolveReelMediaUrl("data:text/html,evil")).toBeUndefined();
    expect(resolveReelMediaUrl("https:\\\\evil.example\\video.mp4")).toBeUndefined();
  });

  it("rejects missing media URLs", () => {
    expect(resolveReelMediaUrl(null)).toBeUndefined();
    expect(resolveReelMediaUrl("")).toBeUndefined();
  });
});
