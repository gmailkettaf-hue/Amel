import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api, restoreSession } from "@amal/ui";
import App from "./App";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  authenticate: vi.fn(),
  logout: vi.fn(),
  restoreSession: vi.fn(),
}));

beforeEach(() => vi.mocked(restoreSession).mockResolvedValue(null));
afterEach(() => cleanup());

describe("customer application DOM", () => {
  it("renders the discovery and request areas", async () => {
    vi.mocked(api).mockResolvedValue({ categories: [] } as never);
    render(<App />);
    expect(await screen.findByRole("heading", { name: "ابحث عن حرفي" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "اشرح لنا ما تحتاجه" })).toBeTruthy();
    expect(screen.getByText("مساحة الزبون")).toBeTruthy();
  });

  it("submits the artisan search and renders returned results", async () => {
    const user = userEvent.setup();
    vi.mocked(api).mockImplementation(async (path) => {
      if (String(path).includes("/catalog/categories")) return { categories: [] } as never;
      return { artisans: [{
        user_id: "artisan-1", display_name: "أحمد", bio: "كهربائي", commune: "سطيف",
        years_experience: 5, offering_id: "offer-1", title: "كهرباء المنازل",
        description: null, price_min: 2000, price_max: 4000,
      }] } as never;
    });
    render(<App />);
    await user.type(screen.getByRole("textbox", { name: "الخدمة أو اسم الحرفي" }), "كهرباء");
    await user.click(screen.getByRole("button", { name: "بحث" }));
    expect(await screen.findByText("أحمد")).toBeTruthy();
    expect(screen.getByText("عدد النتائج: 1")).toBeTruthy();
  });

  it("shows an accessible error when search fails", async () => {
    const user = userEvent.setup();
    vi.mocked(api).mockImplementation(async (path) => {
      if (String(path).includes("/catalog/categories")) return { categories: [] } as never;
      throw new Error("تعذر الاتصال بالخادم");
    });
    render(<App />);
    await user.click(screen.getByRole("button", { name: "بحث" }));
    expect((await screen.findAllByRole("alert")).some((alert) => alert.textContent?.includes("تعذر الاتصال بالخادم"))).toBe(true);
  });
});
