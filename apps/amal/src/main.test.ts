import { describe, expect, it } from "vitest";
import { workspaceAppFromPath } from "../../core/src/core-routing";

describe("unified workspace routes", () => {
  it.each([
    ["/customer/", "customer"],
    ["/artisan/profile", "artisan"],
    ["/admin/", "admin"],
    ["/organization/members", "organization"],
    ["/reels/", "reels"],
    ["/advertising/campaigns", "advertising"],
    ["/community/", "community"],
  ] as const)("maps %s to %s", (path, expected) => {
    expect(workspaceAppFromPath(path)).toBe(expected);
  });

  it("does not claim unrelated routes", () => {
    expect(workspaceAppFromPath("/unknown")).toBeNull();
  });
});
