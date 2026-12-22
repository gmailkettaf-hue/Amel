import { describe, expect, it } from "vitest";
import { reelsMcpProtocolVersions, reelsMcpTools } from "../mcp.routes";

describe("Reels MCP contract", () => {
  it("advertises supported MCP protocol versions", () => {
    expect(reelsMcpProtocolVersions).toContain("2025-03-26");
    expect(reelsMcpProtocolVersions).toContain("2025-06-18");
    expect(reelsMcpProtocolVersions).toContain("2025-11-25");
  });
  it("exposes only bounded Reels-owned tools with strict argument schemas", () => {
    expect(reelsMcpTools.map(tool => tool.name)).toEqual([
      "reels.feed", "reels.get", "reels.library", "reels.create_draft",
    ]);
    expect(reelsMcpTools.every(tool => tool.inputSchema.additionalProperties === false)).toBe(true);
    expect(reelsMcpTools.find(tool => tool.name === "reels.create_draft")?.description).toContain("does not upload");
  });
});
