import { describe, expect, it } from "vitest";
import { crossModuleInternalImport } from "./module-boundaries";

const modulesRoot = "/repo/apps/backend/src/modules";
const from = "/repo/apps/backend/src/modules/quotes/quotes.routes.ts";

describe("module import boundaries", () => {
  it("allows imports through another module's public index", () => {
    expect(crossModuleInternalImport(from, "../accounts", modulesRoot)).toBeNull();
    expect(crossModuleInternalImport(from, "../accounts/index.ts", modulesRoot)).toBeNull();
  });

  it("rejects imports into another module's private implementation", () => {
    expect(crossModuleInternalImport(from, "../accounts/services/crypto", modulesRoot)).toBe("accounts");
    expect(crossModuleInternalImport(from, "../artisans/repositories/artisans.repository", modulesRoot)).toBe("artisans");
  });

  it("allows same-module and shared-package imports", () => {
    expect(crossModuleInternalImport(from, "./services/transaction.service", modulesRoot)).toBeNull();
    expect(crossModuleInternalImport(from, "@amal/errors", modulesRoot)).toBeNull();
  });
});
