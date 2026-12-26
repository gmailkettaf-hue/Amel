import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { api, restoreSession, type AmalSession } from "@amal/ui";
import ArtisanProfilePage from "./ArtisanProfilePage";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
  restoreSession: vi.fn(),
}));

const session: AmalSession = {
  accessToken: "access",
  refreshToken: "refresh",
  tokenType: "Bearer",
  expiresIn: 900,
  user: { id: "customer-1", phone: "0550000000", displayName: "زبون", roles: ["customer"] },
};

function renderProfile() {
  return render(
    <MemoryRouter initialEntries={["/artisans/directory-310-001"]}>
      <Routes>
        <Route path="/artisans/:artisanId" element={<ArtisanProfilePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("public artisan profile page", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.mocked(restoreSession).mockResolvedValue(null);
    vi.mocked(api).mockImplementation(async (path, options) => {
      if (String(path).endsWith("/portfolio") && !String(path).includes("/portfolio/")) {
        return {
          items: [
            ...Array.from({ length: 15 }, (_, index) => ({
              id: `portfolio-310-001-${String(index + 1).padStart(2, "0")}`,
              artisan_id: "directory-310-001",
              media_type: "image",
              media_url: `/artisans/artisan-001/images-${index + 1}.jpg`,
              position: index + 1,
              like_count: 0,
              comment_count: 0,
            })),
            { id: "portfolio-310-001-video-01", artisan_id: "directory-310-001", media_type: "video", media_url: "/artisans/artisan-001/videos/sample.mp4", position: 16, like_count: 0, comment_count: 0 },
          ],
        } as never;
      }
      if (String(path).endsWith("/followers/count")) return { count: 12 } as never;
      if (String(path) === "/api/v1/reels/following") return { items: [] } as never;
      if (String(path) === "/api/v1/artisans/portfolio/likes/me") return { itemIds: [] } as never;
      if (String(path).endsWith("/comments") && options?.method !== "POST") return { comments: [] } as never;
      if (String(path).endsWith("/comments") && options?.method === "POST") return { id: "comment-1" } as never;
      if (String(path).endsWith("/profile")) {
        return {
          artisan: {
            user_id: "directory-310-001",
            display_name: "أحمد",
            bio: "أعمال الدهان",
            commune: "سطيف",
            years_experience: 8,
            is_available: 1,
            is_showcase: 0,
          },
          offerings: [{
            offering_id: "offering-1",
            title: "دهان المنازل",
            description: "دهان داخلي وخارجي",
            price_min: 1000,
            price_max: 2000,
            price_type: "fixed",
          }],
        } as never;
      }
      if (String(path) === "/api/v1/conversations/direct") return { id: "conversation-1" } as never;
      return {} as never;
    });
  });

  it("loads artisan details, services and the static portfolio gallery", async () => {
    const { container } = renderProfile();
    expect(await screen.findByRole("heading", { name: "أحمد" })).toBeTruthy();
    expect(screen.getByText("دهان المنازل")).toBeTruthy();
    expect(screen.getByText((_, element) => element?.classList.contains("portfolio-count") === true && /15/.test(element.textContent ?? "") && /1/.test(element.textContent ?? "")).textContent).toContain("15");
    expect(screen.getAllByRole("img", { name: /عمل للحرفي/ })).toHaveLength(15);
    expect(container.querySelectorAll("video")).toHaveLength(1);
  });

  it("shows follower count and lets customers follow and unfollow the artisan", async () => {
    vi.mocked(restoreSession).mockResolvedValue(session);
    renderProfile();
    expect(await screen.findByText("12 متابع")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "متابعة الحرفي" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/reels/follow/artisan/directory-310-001", { method: "POST", body: "{}" }));
    expect(await screen.findByText("13 متابع")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "إلغاء المتابعة" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/reels/follow/artisan/directory-310-001", { method: "DELETE" }));
    expect(await screen.findByText("12 متابع")).toBeTruthy();
  });

  it("loads portfolio likes and comments for a signed-in visitor", async () => {
    vi.mocked(restoreSession).mockResolvedValue(session);
    renderProfile();
    await screen.findByRole("heading", { name: "أحمد" });
    const likeButton = screen.getAllByRole("button", { name: "إعجاب · 0" })[0];
    fireEvent.click(likeButton);
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/artisans/portfolio/portfolio-310-001-01/like", { method: "POST", body: "{}" }));
    fireEvent.click(screen.getAllByRole("button", { name: "التعليقات · 0" })[0]);
    expect(await screen.findByPlaceholderText("اكتب تعليقاً على العمل…")).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText("اكتب تعليقاً على العمل…"), { target: { value: "عمل رائع" } });
    fireEvent.click(screen.getByRole("button", { name: "نشر" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/artisans/portfolio/portfolio-310-001-01/comments", { method: "POST", body: JSON.stringify({ body: "عمل رائع" }) }));
  });

  it("shows follower count and lets a customer follow and unfollow an artisan", async () => {
    vi.mocked(restoreSession).mockResolvedValue(session);
    const original = vi.mocked(api).getMockImplementation();
    vi.mocked(api).mockImplementation(async (path, options) => {
      if (String(path).endsWith("/followers/count")) return { count: 12 } as never;
      if (String(path) === "/api/v1/reels/following") return { items: [] } as never;
      if (String(path) === "/api/v1/reels/follow/artisan/directory-310-001" && options?.method === "POST") return { following: true } as never;
      if (String(path) === "/api/v1/reels/follow/artisan/directory-310-001" && options?.method === "DELETE") return { following: false, changed: true } as never;
      return await original!(path, options) as never;
    });
    renderProfile();
    await screen.findByRole("heading", { name: "أحمد" });
    expect(screen.getByText("12 متابع")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "متابعة الحرفي" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/reels/follow/artisan/directory-310-001", { method: "POST", body: "{}" }));
    expect(await screen.findByText("13 متابع")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "إلغاء المتابعة" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/reels/follow/artisan/directory-310-001", { method: "DELETE" }));
    expect(await screen.findByText("12 متابع")).toBeTruthy();
  });

  it("asks signed-out visitors to sign in before starting a conversation", async () => {
    renderProfile();
    await screen.findByRole("heading", { name: "أحمد" });
    fireEvent.click(screen.getByRole("button", { name: "تواصل مع الحرفي مباشرة" }));
    expect(await screen.findByText(/سجّل الدخول أولاً/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "الانتقال لتسجيل الدخول" }).getAttribute("href")).toBe("/#account");
  });


  it("renders a non-showcase artisan without a bio or services and omits the showcase gallery", async () => {
    vi.mocked(api).mockResolvedValue({
      artisan: {
        user_id: "artisan-2",
        display_name: "",
        bio: null,
        commune: "العلمة",
        years_experience: 0,
        is_available: 0,
        is_showcase: 0,
      },
      offerings: [],
    } as never);
    render(
      <MemoryRouter initialEntries={["/artisans/artisan-2"]}>
        <Routes><Route path="/artisans/:artisanId" element={<ArtisanProfilePage />} /></Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText("لم يضف الحرفي نبذة تعريفية بعد.")).toBeTruthy();
    expect(screen.getByText("لا توجد خدمات منشورة حالياً.")).toBeTruthy();
    expect(screen.getByText("غير متاح حالياً")).toBeTruthy();
    expect(screen.queryByText("معرض الأعمال")).toBeNull();
  });

  it("shows a profile loading error returned by the API", async () => {
    vi.mocked(api).mockRejectedValueOnce(new Error("profile unavailable"));
    renderProfile();
    expect(await screen.findByText("profile unavailable")).toBeTruthy();
  });

  it("rejects direct contact from a non-customer account", async () => {
    vi.mocked(restoreSession).mockResolvedValue({
      ...session,
      user: { ...session.user, roles: ["artisan"] },
    });
    renderProfile();
    await screen.findByRole("heading", { name: "أحمد" });
    fireEvent.click(screen.getByRole("button", { name: "تواصل مع الحرفي مباشرة" }));
    expect(await screen.findByText("يجب استخدام حساب زبون لبدء المحادثة.")).toBeTruthy();
  });

  it("shows a direct-conversation API error", async () => {
    vi.mocked(restoreSession).mockResolvedValue(session);
    vi.mocked(api).mockImplementation(async (path) => {
      if (String(path).endsWith("/profile")) {
        return {
          artisan: {
            user_id: "directory-310-001",
            display_name: "أحمد",
            bio: "أعمال الدهان",
            commune: "سطيف",
            years_experience: 8,
            is_available: 1,
            is_showcase: 0,
          },
          offerings: [],
        } as never;
      }
      throw new Error("conversation unavailable");
    });
    renderProfile();
    await screen.findByRole("heading", { name: "أحمد" });
    fireEvent.click(screen.getByRole("button", { name: "تواصل مع الحرفي مباشرة" }));
    expect(await screen.findByText("conversation unavailable")).toBeTruthy();
  });

  it("lets a signed-in user unlike an item and delete only their own comment", async () => {
    vi.mocked(restoreSession).mockResolvedValue(session);
    const original = vi.mocked(api).getMockImplementation();
    vi.mocked(api).mockImplementation(async (path, options) => {
      const p = String(path);
      if (p === "/api/v1/artisans/portfolio/likes/me") return { itemIds: ["portfolio-310-001-01"] } as never;
      if (p.endsWith("/comments") && options?.method !== "POST") return { comments: [{ id: "comment-own", user_id: "customer-1", display_name: "زبون", body: "تعليق خاص بي", created_at: 1 }] } as never;
      if (p.endsWith("/like") && options?.method === "DELETE") return { liked: false, changed: true } as never;
      if (p.endsWith("/comment-own") && options?.method === "DELETE") return { deleted: true } as never;
      return await original!(path, options) as never;
    });
    renderProfile();
    await screen.findByRole("heading", { name: "أحمد" });
    fireEvent.click(screen.getAllByRole("button", { name: "أعجبني · 0" })[0]);
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/artisans/portfolio/portfolio-310-001-01/like", { method: "DELETE" }));
    fireEvent.click(screen.getAllByRole("button", { name: "التعليقات · 0" })[0]);
    expect(await screen.findByText("تعليق خاص بي")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "حذف" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/artisans/portfolio/comments/comment-own", { method: "DELETE" }));
  });

  it("prompts signed-out visitors before liking or commenting on portfolio media", async () => {
    renderProfile();
    await screen.findByRole("heading", { name: "أحمد" });
    fireEvent.click(screen.getAllByRole("button", { name: "إعجاب · 0" })[0]);
    expect(await screen.findByText(/سجّل الدخول أولاً للإعجاب/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "التعليقات · 0" })[0]);
    expect(await screen.findByText("سجّل الدخول لإضافة تعليق.")).toBeTruthy();
  });

  it("creates a direct conversation for an authenticated customer", async () => {
    vi.mocked(restoreSession).mockResolvedValue(session);
    renderProfile();
    await screen.findByRole("heading", { name: "أحمد" });
    fireEvent.click(screen.getByRole("button", { name: "تواصل مع الحرفي مباشرة" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/conversations/direct", {
      method: "POST",
      body: JSON.stringify({ artisanId: "directory-310-001" }),
    }));
    expect(await screen.findByText(/تم إنشاء المحادثة/)).toBeTruthy();
  });
});
