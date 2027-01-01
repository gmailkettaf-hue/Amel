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
    const result = scopeWorkspaceStyles("reels", "@import url('https://fonts.example.test/arabic.css');\n.reels-app{font-family:Arabic,sans-serif}");
    expect(result.indexOf("@import")).toBeLessThan(result.indexOf("@scope"));
    expect(result).toContain(".reels-app{font-family:Arabic,sans-serif}");
  });

  it("normalizes legacy purple and green palettes to the shared blue identity", () => {
    const result = scopeWorkspaceStyles("customer", ":root{--amal-primary:#59416A;color:#29232D}.category-chip{background:#F0E5E8}");
    expect(result).toContain("--amal-primary:#315B82");
    expect(result).toContain("color:#263F57");
    expect(result).toContain("background:#EAF3FB");
    expect(result).toContain("--amal-plum-950: var(--amal-color-brand-strong");
  });

  it("applies shared light surfaces and controls to Organization and Advertising", () => {
    const organization = scopeWorkspaceStyles("organization", ".org-primary{background:#59416A}");
    const advertising = scopeWorkspaceStyles("advertising", ".sidebar{background:#17232e}.metric-card{background:#192631}");
    expect(organization).toContain(".org-primary { background-color: var(--amal-color-brand");
    expect(organization).toContain(".org-panel");
    expect(advertising).toContain(".advertising-app .side-link.selected");
    expect(advertising).toContain(".advertising-app .metric-card strong");
    expect(advertising).toContain(".advertising-app .welcome-panel");
  });

  it("normalizes legacy green, beige, and translucent palette values without losing alpha", () => {
    const result = scopeWorkspaceStyles("artisan", ".hero{background:#21483c;color:#98713d;box-shadow:0 0 0 #21483c20;outline-color:rgba(48,32,61,.14)}.surface{background:#fffefa}.community{background:#e8dce9}");
    expect(result).toContain("background:#234E70");
    expect(result).toContain("color:#A96B25");
    expect(result).toContain("#234E7020");
    expect(result).toContain("background:#FFFFFF");
    expect(result).toContain("background:#DCECF9");
    expect(result).toContain("rgba(35, 78, 112,");
  });
});
