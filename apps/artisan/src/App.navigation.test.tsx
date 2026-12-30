import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { api, restoreSession, type AmalSession } from "@amal/ui";
import App from "./App";

vi.mock("@amal/ui", () => ({
  getCoreAppUrl: vi.fn(() => "https://amal-core.pages.dev/"),
  AmalAppNavigation: () => null,
  api: vi.fn(),
  logout: vi.fn(),
  restoreSession: vi.fn(),
  SupportCenter: () => null,
  isStaleSessionRequest: vi.fn(() => false),
}));

const session: AmalSession = {
  accessToken: "a",
  refreshToken: "r",
  tokenType: "Bearer",
  expiresIn: 900,
  user: { id: "artisan-1", phone: "0550000000", displayName: "حرفي", roles: ["artisan"] },
};

beforeEach(() => {
  vi.mocked(restoreSession).mockResolvedValue(session);
  vi.mocked(api).mockImplementation(async (path) => {
    const p = String(path);
    if (p === "/api/v1/artisans/me") {
      return {
        userId: "artisan-1", displayName: "حرفي", bio: null, commune: "سطيف",
        yearsExperience: 2, isAvailable: true, approvalStatus: "approved", approvalReason: null,
      } as never;
    }
    if (p === "/api/v1/artisans/me/offerings") return { offerings: [] } as never;
    if (p === "/api/v1/catalog/categories") return { categories: [] } as never;
    if (p === "/api/v1/requests/open") return { requests: [] } as never;
    if (p === "/api/v1/services/me") return { services: [] } as never;
    if (p === "/api/v1/conversations") return { conversations: [] } as never;
    if (p === "/api/v1/notifications") return { notifications: [] } as never;
    if (p === "/api/v1/notifications/unread-count") return { count: 0 } as never;
    if (p === "/api/v1/artisans/me/portfolio") return { items: [] } as never;
    return {} as never;
  });
});

afterEach(() => cleanup());

describe("artisan workspace navigation", () => {
  it("switches all desktop and mobile navigation destinations", async () => {
    render(<App />);
    await screen.findByText("مرحباً، حرفي");

    const desktop = document.querySelector(".dashboard-nav") as HTMLElement;
    for (const [label, id] of [
      ["المجتمع والأعمال", "portfolio"],
      ["الرسائل", "messages"],
      ["الإشعارات", "notifications"],
      ["فرص العمل", "requests"],
      ["ملفي", "profile"],
    ]) {
      fireEvent.click(within(desktop).getByRole("link", { name: label }));
      await waitFor(() => expect((id === "profile" ? document.querySelector(".dash-grid") : document.getElementById(id))?.className).not.toContain("app-view-hidden"));
    }

    const mobile = screen.getByRole("navigation", { name: "التنقل في مساحة الحرفي" });
    for (const [label, id] of [
      ["أعمالي", "portfolio"],
      ["الرسائل", "messages"],
      ["التنبيهات", "notifications"],
      ["الفرص", "requests"],
      ["ملفي", "profile"],
    ]) {
      fireEvent.click(within(mobile).getByRole("link", { name: label }));
      await waitFor(() => expect(document.getElementById(id)?.className).not.toContain("app-view-hidden"));
    }
  });

  it("covers the home shortcuts and the legacy bottom navigation", async () => {
    render(<App />);
    await screen.findByText("مرحباً، حرفي");

    fireEvent.click(screen.getByRole("link", { name: "أمال." }));
    fireEvent.click(screen.getByRole("link", { name: "معرض أعمالي" }));
    await waitFor(() => expect(document.getElementById("portfolio")?.className).not.toContain("app-view-hidden"));
    fireEvent.click(screen.getByRole("link", { name: /الرسائل الخاصة/ }));
    fireEvent.click(within(document.getElementById("home") as HTMLElement).getByRole("link", { name: /الإشعارات/ }));
    fireEvent.click(screen.getByRole("link", { name: "اكتشف فرص العمل" }));
    fireEvent.click(screen.getByRole("link", { name: "تحديث ملفك وخدماتك" }));

    const legacy = screen.getByRole("navigation", { name: "التنقل الرئيسي" });
    for (const label of ["الرئيسية", "الطلبات", "الخدمات", "الرسائل", "ملفي"]) {
      fireEvent.click(within(legacy).getByRole("link", { name: new RegExp(label) }));
    }
    await waitFor(() => expect(document.querySelector(".dash-grid")?.className).not.toContain("app-view-hidden"));
  });
});
