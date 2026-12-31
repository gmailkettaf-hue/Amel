import { describe, expect, it } from "vitest";
import { safeCommunityApiUrl } from "./communityApi";

describe("safeCommunityApiUrl", () => {
  it("accepts the production and staging Community Workers", () => {
    expect(safeCommunityApiUrl("https://amal-community-backend.wissal-algeria.workers.dev", false))
      .toBe("https://amal-community-backend.wissal-algeria.workers.dev");
    expect(safeCommunityApiUrl("https://amal-community-backend-staging.wissal-algeria.workers.dev/", false))
      .toBe("https://amal-community-backend-staging.wissal-algeria.workers.dev");
  });

  it("rejects arbitrary origins, insecure Worker URLs, ports and path prefixes", () => {
    expect(safeCommunityApiUrl("https://evil.example", false)).toBeUndefined();
    expect(safeCommunityApiUrl("http://amal-community-backend.wissal-algeria.workers.dev", false)).toBeUndefined();
    expect(safeCommunityApiUrl("https://amal-community-backend.wissal-algeria.workers.dev:444", false)).toBeUndefined();
    expect(safeCommunityApiUrl("https://amal-community-backend.wissal-algeria.workers.dev/api", false)).toBeUndefined();
    expect(safeCommunityApiUrl("https://amal-community-backend.wissal-algeria.workers.dev/?next=https://evil.example", false)).toBeUndefined();
  });

  it("allows local HTTP endpoints only in development", () => {
    expect(safeCommunityApiUrl("http://localhost:8787/", true)).toBe("http://localhost:8787");
    expect(safeCommunityApiUrl("http://127.0.0.1:8787/", true)).toBe("http://127.0.0.1:8787");
    expect(safeCommunityApiUrl("http://localhost:8787/", false)).toBeUndefined();
    expect(safeCommunityApiUrl("http://evil.example/", true)).toBeUndefined();
  });
});
