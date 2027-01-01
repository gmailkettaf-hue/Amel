import { describe, expect, it } from "vitest";
import { scopeWorkspaceStyles } from "./workspace-styles";

describe("scopeWorkspaceStyles", () => {
  it("isolates legacy selectors to the active workspace", () => {
    const result = scopeWorkspaceStyles("community", ":root{color:red}body{margin:0}.topbar{position:sticky}");
    expect(result).toContain('@scope (.amal-workspace-content[data-amal-workspace="community"])');
    expect(result).toContain(":scope{color:red}");
    expect(result).toContain("body{margin:0}");
    expect(result).toContain(".topbar{position:sticky}");
    expect(result).toContain(".topbar, .site-header, .sidebar");
    expect(result).toContain("var(--amal-color-brand, #2563a6)");
    expect(result).not.toContain(":root{");
  });

  it("keeps external font imports outside the scope block", () => {
    const result = scopeWorkspaceStyles("reels", "@import url(\'https://fonts.example.test/arabic.css\');\n.reels-app{font-family:Arabic,sans-serif}");
    expect(result.indexOf("@import")).toBeLessThan(result.indexOf("@scope"));
    expect(result).toContain(".reels-app{font-family:Arabic,sans-serif}");
  });
});
