import { describe, expect, it } from "vitest";
import { scopeWorkspaceStyles } from "./workspace-styles";

describe("scopeWorkspaceStyles", () => {
  it("isolates legacy selectors to the active workspace", () => {
    const result = scopeWorkspaceStyles("community", ":root{color:red}body{margin:0}.topbar{position:sticky}");
    expect(result).toContain('@scope (.amal-workspace-content[data-amal-workspace="community"])');
    expect(result).toContain(":scope{color:red}");
    expect(result).toContain(":scope{margin:0}");
    expect(result).not.toContain("body{");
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

  it("preserves semantic Advertising action and status colors on light surfaces", () => {
    const result = scopeWorkspaceStyles("advertising", ".action-row button:first-child{background:#203b30}.status-pill.status-approved{color:#bce0c8}.status-banner.warning{background:#392e20}");
    expect(result).toContain(".action-row button:first-child { background: #e8f4eb");
    expect(result).toContain(".status-pill.status-approved { background: #e8f4eb");
    expect(result).toContain(".status-pill.status-rejected { background: #fff0ed");
    expect(result).toContain(".status-banner.warning { background: #fff6e8");
  });

import { describe, expect, it } from "vitest";
import { scopeWorkspaceStyles } from "./workspace-styles";

describe("scopeWorkspaceStyles", () => {
  it("isolates legacy selectors to the active workspace", () => {
    const result = scopeWorkspaceStyles("community", ":root{color:red}body{margin:0}.topbar{position:sticky}");
    expect(result).toContain('@scope (.amal-workspace-content[data-amal-workspace="community"])');
    expect(result).toContain(":scope{color:red}");
    expect(result).toContain(":scope{margin:0}");
    expect(result).not.toContain("body{");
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

  it("applies light surfaces and readable controls to Advertising forms and tables", () => {
    const result = scopeWorkspaceStyles("advertising", ".data-form{background:#14212b}.data-form input{background:#101922}.table-wrap th{background:#14212b}");
    expect(result).toContain(":scope .advertising-app .data-form { background: var(--amal-glass");
    expect(result).toContain(":scope .advertising-app :is(.data-form input");
    expect(result).toContain(":scope .advertising-app .table-wrap th");
  });

  it("keeps the Community hero on the shared light AMAL surface", () => {
    const result = scopeWorkspaceStyles("community", ".community .intro{background:#30203d;color:#fff}.community .intro em{color:#d9c1d8}");
    expect(result).toContain(":scope .community .intro { background: linear-gradient(120deg, #eaf3fb, #dcecf9)");
    expect(result).toContain(":scope .community .intro h1");
    expect(result).toContain(":scope .community .intro em");
  });

  it("applies the shared light identity to the Advertising sign-in page", () => {
    const result = scopeWorkspaceStyles("advertising", ".auth-page{background:#101720}.auth-card{background:#18232e}");
    expect(result).toContain(":scope .auth-page { color: var(--amal-color-text");
    expect(result).toContain(":scope .auth-card { background: var(--amal-glass");
    expect(result).toContain(":scope .auth-card .primary-button");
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
  
  it("normalizes remaining warm and muted legacy surfaces across workspaces", () => {
    const result = scopeWorkspaceStyles("customer", ".a{background:#e1e2d8;border:#fcf8ef}.b{background:#e2e5d9;color:#d9ded5}.c{background:#ead9b420;border-color:#e9e8df}.d{background:#e8e8df;color:#e6e5db}.e{background:#e8eee4;color:#f2f4ed}.f{color:#78847b;background:#eadfc7}.g{background:#e2cfd7;border-color:#eee7ee;color:#f1eff1}");
    for (const color of ["#DCE7F1", "#F7FBFF", "#FFF6E820", "#EAF3FB", "#71869B"]) {
      expect(result).toContain(color);
    }
  });
  
  it("keeps document-root layout selectors inside the active workspace", () => {
    const result = scopeWorkspaceStyles("community", "html{min-width:320px}body{margin:0;padding-bottom:68px}.community{min-height:100vh}");
    expect(result).toContain(":scope{min-width:320px}");
    expect(result).toContain(":scope{margin:0;padding-bottom:68px}");
    expect(result).not.toContain("html{");
    expect(result).not.toContain("body{");
  });

  it("normalizes residual dark-green brand and muted green palette values", () => {
    const result = scopeWorkspaceStyles("admin", ".brand{background:#174b3c;color:#173f34}.muted{color:#53645c;border:#7c8981}.surface{background:#e4e9e2}");
    for (const color of ["#234E70", "#174B7D", "#71869B", "#DCE7F1"]) {
      expect(result).toContain(color);
    }
  });

  it("normalizes residual cool-neutral and purple legacy surfaces with alpha preserved", () => {
    const result = scopeWorkspaceStyles("reels", ".feed{background:#e8dfe8;color:#52645a}.card{background:#f5f0f2;border:#e2d6e4}.overlay{background:#59416a33}.surface{background:#f7faf5}");
    expect(result).toContain("#DCE7F1");
    expect(result).toContain("#71869B");
    expect(result).toContain("#EAF3FB");
    expect(result).toContain("#315B8233");
    expect(result).toContain("#F7FBFF");
  });
});

    const result = scopeWorkspaceStyles("advertising", ".data-form{background:#14212b}.data-form input{background:#101922}.table-wrap th{background:#14212b}");
    expect(result).toContain(":scope .advertising-app .data-form { background: var(--amal-glass");
    expect(result).toContain(":scope .advertising-app :is(.data-form input");
    expect(result).toContain(":scope .advertising-app .table-wrap th");
  });

  it("keeps the Community hero on the shared light AMAL surface", () => {
    const result = scopeWorkspaceStyles("community", ".community .intro{background:#30203d;color:#fff}.community .intro em{color:#d9c1d8}");
    expect(result).toContain(":scope .community .intro { background: linear-gradient(120deg, #eaf3fb, #dcecf9)");
    expect(result).toContain(":scope .community .intro h1");
    expect(result).toContain(":scope .community .intro em");
  });

  it("applies the shared light identity to the Advertising sign-in page", () => {
    const result = scopeWorkspaceStyles("advertising", ".auth-page{background:#101720}.auth-card{background:#18232e}");
    expect(result).toContain(":scope .auth-page { color: var(--amal-color-text");
    expect(result).toContain(":scope .auth-card { background: var(--amal-glass");
    expect(result).toContain(":scope .auth-card .primary-button");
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
  
  it("normalizes remaining warm and muted legacy surfaces across workspaces", () => {
    const result = scopeWorkspaceStyles("customer", ".a{background:#e1e2d8;border:#fcf8ef}.b{background:#e2e5d9;color:#d9ded5}.c{background:#ead9b420;border-color:#e9e8df}.d{background:#e8e8df;color:#e6e5db}.e{background:#e8eee4;color:#f2f4ed}.f{color:#78847b;background:#eadfc7}.g{background:#e2cfd7;border-color:#eee7ee;color:#f1eff1}");
    for (const color of ["#DCE7F1", "#F7FBFF", "#FFF6E820", "#EAF3FB", "#71869B"]) {
      expect(result).toContain(color);
    }
  });
  
  it("keeps document-root layout selectors inside the active workspace", () => {
    const result = scopeWorkspaceStyles("community", "html{min-width:320px}body{margin:0;padding-bottom:68px}.community{min-height:100vh}");
    expect(result).toContain(":scope{min-width:320px}");
    expect(result).toContain(":scope{margin:0;padding-bottom:68px}");
    expect(result).not.toContain("html{");
    expect(result).not.toContain("body{");
  });

  it("normalizes residual dark-green brand and muted green palette values", () => {
    const result = scopeWorkspaceStyles("admin", ".brand{background:#174b3c;color:#173f34}.muted{color:#53645c;border:#7c8981}.surface{background:#e4e9e2}");
    for (const color of ["#234E70", "#174B7D", "#71869B", "#DCE7F1"]) {
      expect(result).toContain(color);
    }
  });

  it("normalizes residual cool-neutral and purple legacy surfaces with alpha preserved", () => {
    const result = scopeWorkspaceStyles("reels", ".feed{background:#e8dfe8;color:#52645a}.card{background:#f5f0f2;border:#e2d6e4}.overlay{background:#59416a33}.surface{background:#f7faf5}");
    expect(result).toContain("#DCE7F1");
    expect(result).toContain("#71869B");
    expect(result).toContain("#EAF3FB");
    expect(result).toContain("#315B8233");
    expect(result).toContain("#F7FBFF");
  });
});
