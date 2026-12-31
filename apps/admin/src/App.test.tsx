import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api, logout, restoreSession, type AmalSession } from "@amal/ui";
import App from "./App";

vi.mock("@amal/ui", async () => ({
  ...(await vi.importActual<typeof import("@amal/ui")>("@amal/ui")),
  getCoreAppUrl: vi.fn(() => "https://amal-core.pages.dev/"),
  AmalAppNavigation: () => null,
  api: vi.fn(),
  logout: vi.fn(),
  restoreSession: vi.fn(),
  SupportCenter: () => null,
  isStaleSessionRequest: vi.fn(() => false),
}));

const session: AmalSession = {
  accessToken: "access", tokenType: "Bearer", expiresIn: 900,
  user: { id: "admin-1", phone: "0550000000", displayName: "مشرف", roles: ["admin"] },
};
const cases = [
  { id: "c1", target_type: "artisan", target_id: "a-1", reporter_id: "u-1", reason: "مخالفة شروط", created_at: 1700000000000, updated_at: 1700000000000, status: "pending" as const },
  { id: "c2", target_type: "customer", target_id: "u-2", reporter_id: "u-3", reason: "بلاغ قديم", created_at: 1700000000000, updated_at: 1700000000000, status: "reviewing" as const },
  { id: "c3", target_type: "artisan", target_id: "a-3", reporter_id: "u-4", reason: "تم الحل", created_at: 1700000000000, updated_at: 1700000000000, status: "resolved" as const },
  { id: "c4", target_type: "customer", target_id: "u-5", reporter_id: "u-6", reason: "بلاغ مرفوض", created_at: 1700000000000, updated_at: 1700000000000, status: "dismissed" as const },
];
const metrics = { users: { total: 0, active: 0, suspended: 0 }, campaigns: { total: 0, approved: 0, pending: 0 }, reels: { total: 0, published: 0, pending: 0 }, moderation: { total: 0, pending: 0 }, outbox: { pending: 0, failed: 0, deadLetters: 0 } };
const notifications = [
  { id: "n1", type: "report", title: "بلاغ جديد", body: "يرجى المراجعة", read_at: null, created_at: 1700000000000 },
  { id: "n2", type: "report", title: "تنبيه قديم", body: "تمت القراءة", read_at: 1700000000000, created_at: 1700000000000 },
];
function mockDashboard() {
  vi.mocked(api).mockImplementation(async (path) => {
    if (String(path).includes("/admin/moderation")) return { cases } as never;
    if (String(path).includes("/notifications")) return { notifications } as never;
    if (String(path).includes("/admin/metrics")) return metrics as never;
    return {} as never;
  });
}
beforeEach(() => {
  vi.mocked(restoreSession).mockResolvedValue(null);
  vi.mocked(api).mockResolvedValue({ cases: [], notifications: [] } as never);



});
afterEach(() => cleanup());

describe("admin DOM workflows", () => {
  it("creates an admin-managed artisan with a separate directory address and no phone number", async () => {
    const user = userEvent.setup();
    const categories = [{ id: "cat-electric", nameAr: "الكهرباء", nameFr: "Electricite", slug: "electricite", isActive: true }];
    vi.mocked(restoreSession).mockResolvedValue(session);
    vi.mocked(api).mockImplementation(async (path, init) => {
      const p = String(path);
      if (p === "/api/v1/admin/moderation") return { cases } as never;
      if (p === "/api/v1/notifications") return { notifications } as never;
      if (p === "/api/v1/admin/artisans") return { items: [] } as never;
      if (p === "/api/v1/catalog/admin/categories") return { categories } as never;
      if (p === "/api/v1/catalog/admin/items") return { items: [] } as never;
      if (p === "/api/v1/admin/artisans" && init?.method === "POST") return { userId: "directory-1" } as never;
      if (p.includes("/admin/metrics")) return metrics as never;
      return {} as never;
    });
    render(<App />);
    await screen.findByRole("heading", { name: "مركز المتابعة والإشراف." });
    await user.type(screen.getByLabelText("اسم الحرفي"), "حرفي سطيف");
    await user.type(screen.getByLabelText("البلدية"), "العلمة");
    await user.type(screen.getByLabelText("العنوان التفصيلي"), "حي 500 مسكن");
    await user.selectOptions(screen.getByLabelText("التخصص / التصنيف"), "cat-electric");
    await user.type(screen.getByLabelText("الخدمة الأولى"), "تركيب الكهرباء");
    await user.click(screen.getByRole("button", { name: "إضافة الحرفي" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/admin/artisans", {
      method: "POST",
      body: JSON.stringify({
        displayName: "حرفي سطيف", bio: null, commune: "العلمة", addressText: "حي 500 مسكن",
        yearsExperience: 0,
        initialOffering: { categoryId: "cat-electric", title: "تركيب الكهرباء", description: null, priceType: "quote" },
      }),
    }));
    expect(await screen.findByText("تم إنشاء ملف الحرفي ومعرّفه الداخلي. الملف بانتظار الاعتماد.")).toBeTruthy();
  });

  it("routes unauthenticated administrators to the Core sign-in gateway", async () => {
    vi.mocked(restoreSession).mockRejectedValue(new Error("expired"));
    render(<App />);
    expect(await screen.findByRole("heading", { name: "دخول المشرفين." })).toBeTruthy();
    const link = await screen.findByRole("link", { name: "المتابعة إلى تسجيل الدخول" });
    expect(link.getAttribute("href")).toContain("returnTo=");
    expect(screen.queryByText(/Facebook/i)).toBeNull();
  });

  





  it("shows a recoverable error when admin session restoration fails", async () => {
    vi.mocked(restoreSession).mockRejectedValue(new Error("session service unavailable"));
    render(<App />);
    expect(await screen.findByRole("heading", { name: "دخول المشرفين." })).toBeTruthy();
    expect((await screen.findByRole("alert")).textContent).toContain("session service unavailable");
  });

  it("restores an admin session, loads cases and notifications, and displays counters", async () => {
    mockDashboard();
    vi.mocked(restoreSession).mockResolvedValue(session);
    render(<App />);
    expect(await screen.findByRole("heading", { name: "مركز المتابعة والإشراف." })).toBeTruthy();
    expect(screen.getByText("بلاغات جديدة").previousElementSibling?.textContent).toBe("1");
    expect(screen.getByText("قيد المراجعة").previousElementSibling?.textContent).toBe("1");
    expect(screen.getByText("تم حلها").previousElementSibling?.textContent).toBe("1");
    expect(screen.getByText("بلاغ جديد")).toBeTruthy();
    expect(screen.getByText("تنبيه قديم")).toBeTruthy();
  });

  it("rejects restored non-admin sessions", async () => {
    vi.mocked(restoreSession).mockResolvedValue({ ...session, user: { ...session.user, roles: ["customer"] } });
    render(<App />);
    expect(await screen.findByRole("heading", { name: "دخول المشرفين." })).toBeTruthy();
  });

  

  

  

  it("creates a catalog category from the admin workspace", async () => {
    const user = userEvent.setup();
    mockDashboard();
    vi.mocked(restoreSession).mockResolvedValue({ ...session, user: { ...session.user, roles: ["super_admin"] } });
    render(<App />);
    await screen.findByText("بلاغ جديد");
    await user.type(screen.getByLabelText("الاسم بالعربية"), "سباكة");
    await user.type(screen.getByLabelText("الاسم بالفرنسية"), "Plomberie");
    await user.type(screen.getAllByLabelText("الرابط المختصر (slug)")[0], "plomberie");
    await user.click(screen.getByRole("button", { name: "إضافة التصنيف" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/catalog/categories", {
      method: "POST",
      body: JSON.stringify({ nameAr: "سباكة", nameFr: "Plomberie", slug: "plomberie" }),
    }));
    expect(await screen.findByText("تمت إضافة التصنيف.")).toBeTruthy();
  });

  it("keeps the dashboard usable when optional outbox and catalog sections fail", async () => {
    vi.mocked(restoreSession).mockResolvedValue(session);
    vi.mocked(api).mockImplementation(async path => {
      if (String(path).includes("/admin/moderation")) return { cases } as never;
      if (String(path).includes("/notifications")) return { notifications } as never;
      if (String(path).includes("/admin/outbox/dead-letters")) throw new Error("outbox unavailable");
      if (String(path).includes("/catalog/admin/categories")) throw new Error("catalog unavailable");
      if (String(path).includes("/admin/metrics")) return metrics as never;
      return {} as never;
    });
    render(<App />);
    expect(await screen.findByRole("heading", { name: "مركز المتابعة والإشراف." })).toBeTruthy();
    expect((await screen.findByRole("alert")).textContent).toContain("أحداث Outbox، الكتالوج");
  });

  it("filters cases by all statuses and searches case fields", async () => {
    const user = userEvent.setup();
    mockDashboard();
    vi.mocked(restoreSession).mockResolvedValue(session);
    render(<App />);
    await screen.findByText("بلاغ جديد");
    expect(screen.getByText("مخالفة شروط")).toBeTruthy();
    expect(screen.getByText("بلاغ قديم")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "المحلولة" }));
    expect(screen.getByText("تم الحل")).toBeTruthy();
    expect(screen.queryByText("مخالفة شروط")).toBeNull();
    await user.click(screen.getByRole("button", { name: "المرفوضة" }));
    expect(screen.getByText("بلاغ مرفوض")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "الكل" }));
    await user.type(screen.getByRole("textbox", { name: "بحث في البلاغات" }), "a-1");
    expect(screen.getByText("مخالفة شروط")).toBeTruthy();
    expect(screen.queryByText("بلاغ قديم")).toBeNull();
    await user.clear(screen.getByRole("textbox", { name: "بحث في البلاغات" }));
    await user.type(screen.getByRole("textbox", { name: "بحث في البلاغات" }), "not-found");
    expect(screen.getByText("لا توجد بلاغات في هذا التصنيف")).toBeTruthy();
  });

  it("marks unread notifications as read", async () => {
    const user = userEvent.setup();
    mockDashboard();
    vi.mocked(restoreSession).mockResolvedValue(session);
    render(<App />);
    await screen.findByText("بلاغ جديد");
    const notification = screen.getByText("بلاغ جديد").closest("article");
    await user.click(within(notification as HTMLElement).getByRole("button", { name: "تعليم كمقروء" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/notifications/n1/read", { method: "PATCH" }));
  });

  it("handles load, notification, and moderation failures", async () => {
    const user = userEvent.setup();
    vi.mocked(restoreSession).mockResolvedValue(session);
    vi.mocked(api).mockRejectedValue(new Error("server unavailable"));
    render(<App />);
    expect((await screen.findByRole("alert")).textContent).toContain("server unavailable");
    await user.click(screen.getAllByRole("button", { name: "تحديث" })[0]);
    expect((await screen.findByRole("alert")).textContent).toContain("server unavailable");
  });

  it("resolves, dismisses and starts review of cases, then logs out", async () => {
    const user = userEvent.setup();
    mockDashboard();
    vi.mocked(restoreSession).mockResolvedValue(session);
    render(<App />);
    await screen.findByText("بلاغ جديد");
    await user.click(screen.getAllByRole("button", { name: "حلّ البلاغ" })[0]);
    expect((await screen.findByRole("status")).textContent).toContain("تم تحديث حالة البلاغ");
    await user.click(screen.getAllByRole("button", { name: "رفض" })[0]);
    await user.click(screen.getAllByRole("button", { name: "بدء المراجعة" })[0]);
    await user.click(screen.getByRole("button", { name: "خروج" }));
    expect(logout).toHaveBeenCalled();
    expect(await screen.findByRole("heading", { name: "دخول المشرفين." })).toBeTruthy();
  });


  it("covers super-admin access and non-Error fallback branches", async () => {
    const user = userEvent.setup();
    mockDashboard();
    vi.mocked(restoreSession).mockResolvedValue({ ...session, user: { ...session.user, roles: ["super_admin"] } });
    render(<App />);
    await screen.findByText("بلاغ جديد");
    vi.mocked(api).mockImplementation(async (path) => {
      if (String(path).includes("/notifications/n1/read")) throw "read failed";
      if (String(path).includes("/admin/moderation/c1")) throw "decision failed";
      throw "load failed";
    });
    await user.click(screen.getByRole("button", { name: "تعليم كمقروء" }));
    expect(await screen.findByText("تعذر تحديث الإشعار")).toBeTruthy();
    await user.click(screen.getAllByRole("button", { name: "حلّ البلاغ" })[0]);
    expect(await screen.findByText("تعذر تحديث البلاغ")).toBeTruthy();
    await user.click(screen.getAllByRole("button", { name: "تحديث" })[0]);
    expect(await screen.findByText("تعذر تحميل بيانات الإدارة")).toBeTruthy();
  });

  it("waits for dashboard readiness and executes notification and moderation fallback handlers", async () => {
    const user = userEvent.setup();
    mockDashboard();
    vi.mocked(restoreSession).mockResolvedValue(session);
    render(<App />);
    await screen.findByText("بلاغ جديد");
    await waitFor(() => expect((screen.getAllByRole("button", { name: "تعليم كمقروء" })[0] as HTMLButtonElement).disabled).toBe(false));
    vi.mocked(api).mockRejectedValue("offline");
    await user.click(screen.getAllByRole("button", { name: "تعليم كمقروء" })[0]);
    expect(await screen.findByText("تعذر تحديث الإشعار")).toBeTruthy();
    await waitFor(() => expect((screen.getAllByRole("button", { name: "حلّ البلاغ" })[0] as HTMLButtonElement).disabled).toBe(false));
    await user.click(screen.getAllByRole("button", { name: "حلّ البلاغ" })[0]);
    expect(await screen.findByText("تعذر تحديث البلاغ")).toBeTruthy();
    await waitFor(() => expect((screen.getAllByRole("button", { name: "تحديث" })[0] as HTMLButtonElement).disabled).toBe(false));
    await user.click(screen.getAllByRole("button", { name: "تحديث" })[0]);
    expect(await screen.findByText("تعذر تحميل بيانات الإدارة")).toBeTruthy();
  });

  it("covers Error-object moderation and notification failures plus all filter and refresh controls", async () => {
    const user = userEvent.setup();
    mockDashboard();
    vi.mocked(restoreSession).mockResolvedValue(session);
    render(<App />);
    await screen.findByText("بلاغ جديد");
    vi.mocked(api).mockImplementation(async (path) => {
      if (String(path).includes("/notifications/n1/read")) throw new Error("notification error");
      if (String(path).includes("/admin/moderation/c1")) throw new Error("moderation error");
      if (String(path).includes("/admin/moderation")) return { cases } as never;
      if (String(path).includes("/notifications")) return { notifications } as never;
      return {} as never;
    });
    await user.click(screen.getByRole("button", { name: "تعليم كمقروء" }));
    expect(await screen.findByText("notification error")).toBeTruthy();
    await user.click(screen.getAllByRole("button", { name: "حلّ البلاغ" })[0]);
    expect(await screen.findByText("moderation error")).toBeTruthy();
    await user.click(screen.getAllByRole("button", { name: "تحديث" })[1]);
    await user.click(screen.getByRole("button", { name: "المفتوحة" }));
  });

  it("reviews pending Reels from the moderation queue", async () => {
    const user = userEvent.setup();
    const pending = [{ id: "reel-1", publisher_type: "artisan", publisher_id: "artisan-1", caption: "عمل تجريبي", media_asset_id: "media-1", created_at: 1700000000000 }];
    vi.mocked(restoreSession).mockResolvedValue(session);
    vi.mocked(api).mockImplementation(async path => {
      if (String(path).includes("/admin/moderation")) return { cases } as never;
      if (String(path).includes("/notifications")) return { notifications } as never;
      if (String(path).includes("/admin/reels/pending")) return { items: pending } as never;
      return {} as never;
    });
    render(<App />);
    expect(await screen.findByText("عمل تجريبي")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "اعتماد ونشر" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/admin/reels/reel-1/review", { method: "PATCH", body: JSON.stringify({ decision: "approve" }) }));
    expect(await screen.findByText("تم اعتماد المقطع ونشره.")).toBeTruthy();
    await user.click(within(screen.getByText("عمل تجريبي").closest("article") as HTMLElement).getByRole("button", { name: "رفض" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/admin/reels/reel-1/review", { method: "PATCH", body: JSON.stringify({ decision: "reject" }) }));
    expect(await screen.findByText("تم رفض المقطع.")).toBeTruthy();
  });

  it("handles Error and non-Error failures when reviewing Reels", async () => {
    const user = userEvent.setup();
    let failures = 0;
    vi.mocked(restoreSession).mockResolvedValue(session);
    vi.mocked(api).mockImplementation(async path => {
      if (String(path).includes("/admin/moderation")) return { cases } as never;
      if (String(path).includes("/notifications")) return { notifications } as never;
      if (String(path).includes("/admin/reels/pending")) return { items: [{ id: "reel-1", publisher_type: "artisan", publisher_id: "artisan-1", caption: null, media_asset_id: "media-1", created_at: 1700000000000 }] } as never;
      if (String(path).includes("/admin/reels/reel-1/review")) {
        failures += 1;
        if (failures === 1) throw new Error("review unavailable");
        throw "offline";
      }
      return {} as never;
    });
    render(<App />);
    await screen.findByText("مقطع دون وصف");
    await user.click(screen.getByRole("button", { name: "اعتماد ونشر" }));
    expect(await screen.findByText("review unavailable")).toBeTruthy();
    await user.click(within(screen.getByText("مقطع دون وصف").closest("article") as HTMLElement).getByRole("button", { name: "رفض" }));
    expect(await screen.findByText("تعذر مراجعة المقطع")).toBeTruthy();
  });


  it("rejects an artisan profile with a recorded reason", async () => {
    const user = userEvent.setup();
    const pending = [{ userId: "artisan-pending-1", displayName: "حرفي جديد", bio: "سباك", commune: "سطيف", yearsExperience: 3, approvalStatus: "pending" as const, createdAt: 1700000000000 }];
    vi.mocked(restoreSession).mockResolvedValue(session);
    vi.mocked(api).mockImplementation(async path => {
      if (String(path).includes("/admin/moderation")) return { cases } as never;
      if (String(path).includes("/notifications")) return { notifications } as never;
      if (String(path).includes("/admin/artisans")) return { items: pending } as never;
      return {} as never;
    });
    render(<App />);
    expect(await screen.findByText("حرفي جديد")).toBeTruthy();
    await user.type(screen.getByLabelText("سبب الرفض (إلزامي عند الرفض)"), "يرجى استكمال بيانات الخبرة");
    await user.click(screen.getByRole("button", { name: "رفض مع السبب" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith(
      "/api/v1/admin/artisans/artisan-pending-1/review",
      { method: "PATCH", body: JSON.stringify({ decision: "reject", reason: "يرجى استكمال بيانات الخبرة" }) },
    ));
    expect(await screen.findByText("تم رفض الملف وتسجيل سبب الرفض.")).toBeTruthy();
  });

  it("keeps the admin dashboard available when the Reels queue fails", async () => {
    vi.mocked(restoreSession).mockResolvedValue(session);
    vi.mocked(api).mockImplementation(async path => {
      if (String(path).includes("/admin/moderation")) return { cases } as never;
      if (String(path).includes("/notifications")) return { notifications } as never;
      if (String(path).includes("/admin/reels/pending")) throw new Error("queue unavailable");
      return {} as never;
    });
    render(<App />);
    expect(await screen.findByRole("heading", { name: "مركز المتابعة والإشراف." })).toBeTruthy();
    expect(screen.getByText("لا توجد مقاطع بانتظار المراجعة.")).toBeTruthy();
  });


  it("shows the Admin direct-ad creator and manual activation controls", async () => {
    const managedCampaign = {
      id: "ad-1", owner_id: "admin-1", name: "إعلان الإدارة", objective: "awareness",
      budget_minor: 0, starts_at: 1700000000000, ends_at: 1900000000000,
      status: "approved", activated_at: null, created_at: 1700000000000,
      creative_count: 1,
      creatives: [{ id: "creative-1", title: "عرض Amal", asset_id: "asset-1", destination_url: "https://example.com", status: "approved", review_note: null, created_at: 1700000000000 }],
    };
    let campaignActivated = false;
    vi.mocked(restoreSession).mockResolvedValue(session);
    vi.mocked(api).mockImplementation(async path => {
      const p = String(path);
      if (p === "/api/v1/admin/moderation") return { cases: [] } as never;
      if (p === "/api/v1/notifications") return { notifications: [] } as never;
      if (p === "/api/v1/advertising/admin/pending") return { campaigns: [] } as never;
      if (p.endsWith("/activate")) { campaignActivated = true; return {} as never; }
      if (p.endsWith("/pause")) { campaignActivated = false; return {} as never; }
      if (p === "/api/v1/advertising/admin/campaigns") return { campaigns: [{ ...managedCampaign, activated_at: campaignActivated ? 1800000000000 : null }] } as never;
      if (p === "/api/v1/admin/artisans") return { items: [] } as never;
      if (p === "/api/v1/admin/reels/pending") return { items: [] } as never;
      if (p === "/api/v1/admin/reels/reports") return { items: [] } as never;
      if (p === "/api/v1/admin/artisan-portfolio/comments") return { items: [] } as never;
      if (p === "/api/v1/admin/reels/publication-audit") return { items: [] } as never;
      if (p === "/api/v1/admin/users") return { users: [] } as never;
      if (p === "/api/v1/admin/outbox/dead-letters") return { items: [] } as never;
      if (p === "/api/v1/admin/outbox/summary") return { counts: [], deadLetterCount: 0, oldestPendingAt: null } as never;
      if (p === "/api/v1/catalog/admin/categories") return { categories: [] } as never;
      if (p === "/api/v1/catalog/admin/items") return { items: [] } as never;
      if (p === "/api/v1/admin/audit") return { items: [] } as never;
      if (p === "/api/v1/admin/metrics") return metrics as never;
      return {} as never;
    });
    render(<App />);
    const user = userEvent.setup();
    const apiMock = vi.mocked(api);
    const waitForAdminRefresh = async (count: number) => waitFor(() => {
      expect(apiMock.mock.calls.filter(([requestPath]) => requestPath === "/api/v1/admin/moderation").length).toBeGreaterThanOrEqual(count);
    });
    expect(await screen.findByRole("heading", { name: "إنشاء إعلان من الإدارة" })).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "الإعلانات وإدارة النشر" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "تفعيل الإعلان" })).toBeTruthy();
    expect(screen.getByLabelText("معرّف الوسيط")).toBeTruthy();
    expect(screen.getByText(/رفع الصور والفيديو غير مفعّل/)).toBeTruthy();

    await user.type(screen.getByLabelText("اسم الحملة"), "إعلان تجريبي");
    await user.type(screen.getByLabelText("الميزانية التخطيطية (دج)"), "100");
    fireEvent.change(screen.getByLabelText("بداية العرض"), { target: { value: "2026-12-28T10:00" } });
    fireEvent.change(screen.getByLabelText("نهاية العرض"), { target: { value: "2026-12-30T10:00" } });
    await user.type(screen.getByLabelText("عنوان الإعلان"), "عرض خاص");
    await user.type(screen.getByLabelText("معرّف الوسيط"), "asset-1");
    await user.type(screen.getByLabelText("رابط الوجهة الآمن"), "https://example.com/offer");
    await user.click(screen.getByRole("button", { name: "إنشاء الإعلان" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/advertising/admin/campaigns", {
      method: "POST",
      body: JSON.stringify({
        name: "إعلان تجريبي", objective: "awareness", budgetMinor: 10000,
        startsAt: new Date("2026-12-28T10:00").getTime(), endsAt: new Date("2026-12-30T10:00").getTime(),
        title: "عرض خاص", assetId: "asset-1", destinationUrl: "https://example.com/offer",
      }),
    }));
    await waitForAdminRefresh(2);

    await waitFor(() => expect(screen.getByRole("button", { name: "حفظ الجدولة" }).hasAttribute("disabled")).toBe(false));
    fireEvent.change(screen.getByLabelText("بداية"), { target: { value: "2026-12-29T11:00" } });
    fireEvent.change(screen.getByLabelText("نهاية"), { target: { value: "2026-12-31T11:00" } });
    const scheduleForm = screen.getByRole("button", { name: "حفظ الجدولة" }).closest("form");
    if (!scheduleForm) throw new Error("Schedule form not found");
    fireEvent.submit(scheduleForm);
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/advertising/admin/campaigns/ad-1/schedule", {
      method: "PATCH",
      body: JSON.stringify({
        startsAt: new Date("2026-12-29T11:00").getTime(),
        endsAt: new Date("2026-12-31T11:00").getTime(),
      }),
    }));
    await waitForAdminRefresh(3);

    await waitFor(() => expect(screen.getByRole("button", { name: "تفعيل الإعلان" }).hasAttribute("disabled")).toBe(false));
    await user.click(screen.getByRole("button", { name: "تفعيل الإعلان" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/advertising/admin/campaigns/ad-1/activate", { method: "POST" }));
    await waitForAdminRefresh(4);

    await waitFor(() => expect(screen.getByRole("button", { name: "إيقاف الإعلان" }).hasAttribute("disabled")).toBe(false));
    await user.click(screen.getByRole("button", { name: "إيقاف الإعلان" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/advertising/admin/campaigns/ad-1/pause", { method: "POST" }));
    await waitForAdminRefresh(5);

    await waitFor(() => expect(screen.getByRole("button", { name: "حذف" }).hasAttribute("disabled")).toBe(false));
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    await user.click(screen.getByRole("button", { name: "حذف" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/advertising/admin/campaigns/ad-1", { method: "DELETE" }));
    confirmSpy.mockRestore();
  });


});
