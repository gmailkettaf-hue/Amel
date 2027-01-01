import { describe, expect, it } from "vitest";
import { parseSocialRoles } from "./social-auth";

describe("parseSocialRoles", () => {
  it("keeps an empty role request empty", () => {
    expect(parseSocialRoles("")).toEqual([]);
  });

  it("parses explicitly requested existing roles", () => {
    expect(parseSocialRoles("customer,artisan")).toEqual(["customer", "artisan"]);
  });
});
