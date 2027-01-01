import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AmalAppNavigation } from "./navigation";

afterEach(() => cleanup());

describe("AmalAppNavigation", () => {
  it("keeps the bottom app dock visible for guests watching public Reels", () => {
    render(<AmalAppNavigation currentApp="reels" roles={[]} onNavigate={vi.fn()} />);

    const navigation = screen.getByRole("navigation", { name: "التنقل بين تطبيقات أمال" });
    expect(navigation.querySelectorAll("a").length).toBe(8);
    expect(screen.getByRole("link", { name: "Reels" }).getAttribute("aria-disabled")).toBe(null);
    expect(screen.getByRole("link", { name: /الزبائن/ }).getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByRole("link", { name: "الرئيسية" }).getAttribute("aria-disabled")).toBe(null);
    const styles = navigation.parentElement?.querySelector("style")?.textContent ?? "";
    expect(styles).toContain("background:rgba(231,247,237,.62)");
    expect(styles).toContain("blur(16px) saturate(160%)");
  });
});
