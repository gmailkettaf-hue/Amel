import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import CoreLauncher from "./CoreLauncher";

const signedInSession = {
  accessToken: "test-access-token",
  tokenType: "Bearer" as const,
  expiresIn: 900,
  user: { id: "customer-1", phone: null, displayName: "عميل اختبار", roles: ["customer"] },
};

const previewReel = {
  reel_id: "reel-preview-1",
  caption: "مقطع اختبار",
  publisher_type: "artisan",
  media_url: "https://media.example.test/reel-preview-1.mp4",
  poster_url: "https://media.example.test/reel-preview-1.jpg",
};

vi.mock("@amal/ui", () => ({
  API_BASE: "https://api.example.test",
  api: vi.fn().mockResolvedValue({ items: [], mode: "showcase" }),
  AmalBrandMark: () => <span aria-hidden="true">أ</span>,
  isAdminRole: (roles: string[]) => roles.includes("admin") || roles.includes("super_admin"),
  logout: vi.fn(),
  safeMediaUrl: (value?: string | null) => value || undefined,
}));

vi.mock("./InstallButton", () => ({ default: () => <button type="button">تثبيت التطبيق</button> }));
vi.mock("./SponsoredDisplay", () => ({ SponsoredDisplay: () => <section aria-label="المساحة الإعلانية" /> }));
vi.mock("./CoreReelsStrip", () => ({
  default: ({ onOpen, onOpenAll }: {
    onOpen: (reels: (typeof previewReel)[], index: number) => void;
    onOpenAll: () => void;
  }) => (
    <section aria-label="معاينة Reels">
      <button type="button" onClick={() => onOpen([previewReel, { ...previewReel, reel_id: "reel-preview-2", caption: "المقطع التالي", media_url: "https://media.example.test/reel-preview-2.mp4" }], 0)}>مشاهدة مقطع تجريبي</button>
      <button type="button" onClick={onOpenAll}>عرض كل Reels</button>
    </section>
  ),
}));
vi.mock("../../reels/src/components/ReelVideo", () => ({
  default: ({ src, title, preloadHint, loop = true, onEnded }: { src: string; title: string; preloadHint?: string; loop?: boolean; onEnded?: () => void }) => <video src={src} aria-label={title} preload={preloadHint} loop={loop} onEnded={onEnded} />,
}));
vi.mock("./SignInDialog", () => ({
  default: ({ onAuthenticated, onClose }: {
    onAuthenticated: (session: typeof signedInSession) => void;
    onClose: () => void;
  }) => (
    <section role="dialog" aria-label="تسجيل الدخول إلى أمال">
      <button type="button" onClick={() => onAuthenticated(signedInSession)}>تسجيل دخول تجريبي</button>
      <button type="button" onClick={onClose}>إغلاق</button>
    </section>
  ),
}));

afterEach(() => cleanup());

function renderLauncher(session: typeof signedInSession | null = null) {
  const onAuthenticated = vi.fn();
  const onNavigate = vi.fn();
  const view = render(
    <CoreLauncher
      session={session}
      sponsored={[]}
      authLoading={false}
      authError=""
      onAuthenticated={onAuthenticated}
      onNavigate={onNavigate}
    />,
  );
  return { ...view, onAuthenticated, onNavigate };
}

describe("Green glass Core launcher", () => {
  it("renders the green glass home, sponsored area and app dock", () => {
    renderLauncher();
    expect(document.querySelector(".launcher.core-launcher")).toBeTruthy();
    expect(document.querySelector(".launcher.core-launcher.android-green-bg")).toBeTruthy();
    expect(document.querySelector(".launcher-atmosphere")).toBeTruthy();
    expect(screen.getByLabelText("المساحة الإعلانية")).toBeTruthy();
    const dock = screen.getByRole("navigation", { name: "التنقل بين تطبيقات أمال" });
    expect(within(dock).getByRole("button", { name: "العميل" })).toBeTruthy();
    expect(within(dock).getByRole("button", { name: "الحرفي" })).toBeTruthy();
    expect(within(dock).getByRole("button", { name: "المؤسسات" })).toBeTruthy();
    expect(within(dock).getByRole("button", { name: "Reels" })).toBeTruthy();
    expect(within(dock).getByRole("button", { name: "المنشورات" })).toBeTruthy();
    expect(within(dock).getByRole("button", { name: "الإعلانات" })).toBeTruthy();
  });


  it("shows the agreed white silhouette when no profile photo is available", () => {
    renderLauncher(signedInSession);
    const shortcut = screen.getByRole("button", { name: "مساحتي الشخصية" });
    expect(shortcut.querySelector(".launcher-profile-shortcut-fallback")).toBeTruthy();
    expect(shortcut.querySelector("svg circle")).toBeTruthy();
    expect(shortcut.querySelector("svg path")).toBeTruthy();
  });

  it("opens the signed-in customer's personal space from the circular profile shortcut", () => {
    const { onNavigate } = renderLauncher(signedInSession);
    fireEvent.click(screen.getByRole("button", { name: "مساحتي الشخصية" }));
    expect(onNavigate).toHaveBeenCalledWith("/customer/");
  });

  it("opens the signed-in artisan's personal space from the circular profile shortcut", () => {
    const artisanSession = {
      ...signedInSession,
      user: { ...signedInSession.user, id: "artisan-1", displayName: "حرفي اختبار", roles: ["artisan"] },
    };
    const { onNavigate } = renderLauncher(artisanSession);
    fireEvent.click(screen.getByRole("button", { name: "مساحتي الشخصية" }));
    expect(onNavigate).toHaveBeenCalledWith("/artisan/");
  });

  it("keeps the Jobs section visible when there are no published listings", async () => {
    renderLauncher();
    expect(screen.getByRole("region", { name: "فرص العمل" })).toBeTruthy();
    expect(await screen.findByText("لا توجد فرص عمل منشورة حالياً.")).toBeTruthy();
  });

  it("opens a selected Reel in a full-screen overlay without navigating away", async () => {
    const { onNavigate } = renderLauncher(signedInSession);
    fireEvent.click(screen.getByRole("button", { name: "مشاهدة مقطع تجريبي" }));
    const viewer = screen.getByRole("dialog", { name: "مشاهدة Reels" });
    expect(viewer).toBeTruthy();
    expect(viewer.parentElement).toBe(document.body);
    expect(await screen.findByLabelText("مقطع اختبار")).toBeTruthy();
    expect((screen.getByLabelText("مقطع اختبار") as HTMLVideoElement).preload).toBe("auto");
    expect((screen.getByLabelText("المقطع التالي") as HTMLVideoElement).preload).toBe("auto");
    expect(screen.getByLabelText("المقطع 2 من 2")).toBeTruthy();
    expect(screen.getByLabelText("المقطع التالي")).toBeTruthy();
    expect(onNavigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "إغلاق المشاهدة" }));
    expect(screen.queryByRole("dialog", { name: "مشاهدة Reels" })).toBeNull();
  });

  it("advances to the next Reel when the active clip ends", () => {
    renderLauncher(signedInSession);
    fireEvent.click(screen.getByRole("button", { name: "مشاهدة مقطع تجريبي" }));
    const stage = screen.getByLabelText("مقاطع Reels، مرر للأعلى للمقطع التالي") as HTMLDivElement;
    Object.defineProperty(stage, "clientHeight", { configurable: true, value: 600 });
    const scrollTo = vi.fn();
    Object.defineProperty(stage, "scrollTo", { configurable: true, value: scrollTo });

    const currentVideo = screen.getByLabelText("مقطع اختبار") as HTMLVideoElement;
    expect(currentVideo.loop).toBe(false);
    fireEvent.ended(currentVideo);

    expect(scrollTo).toHaveBeenCalledWith({ top: 600, behavior: "smooth" });
  });

  it("updates the active Reel from native vertical scrolling without resetting the scroll position", () => {
    renderLauncher(signedInSession);
    fireEvent.click(screen.getByRole("button", { name: "مشاهدة مقطع تجريبي" }));
    const stage = screen.getByLabelText("مقاطع Reels، مرر للأعلى للمقطع التالي") as HTMLDivElement;
    Object.defineProperty(stage, "clientHeight", { configurable: true, value: 600 });
    stage.scrollTop = 600;
    fireEvent.scroll(stage);
    expect(screen.getByLabelText("المقطع 2 من 2")).toBeTruthy();
    expect(stage.scrollTop).toBe(600);
  });

  it("closes the in-place viewer with Escape and restores page scrolling", () => {
    const { onNavigate } = renderLauncher(signedInSession);
    const previousOverflow = document.body.style.overflow;
    fireEvent.click(screen.getByRole("button", { name: "مشاهدة مقطع تجريبي" }));
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "مشاهدة Reels" })).toBeNull();
    expect(document.body.style.overflow).toBe(previousOverflow);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("shows عرض الكل for artisans and opens the full artisans directory", () => {
    const { onNavigate } = renderLauncher();
    const artisans = screen.getByRole("region", { name: "حرفيون مقترحون" });
    fireEvent.click(within(artisans).getByRole("button", { name: /عرض الكل/ }));
    expect(onNavigate).toHaveBeenCalledWith("/customer/");
  });

  it("opens the complete jobs list from its عرض الكل control", async () => {
    renderLauncher();
    const jobs = screen.getByRole("region", { name: "فرص العمل" });
    fireEvent.click(within(jobs).getByRole("button", { name: /عرض الكل/ }));
    expect(await screen.findByRole("dialog", { name: "جميع فرص العمل" })).toBeTruthy();
    expect(await within(screen.getByRole("dialog", { name: "جميع فرص العمل" })).findByText("لا توجد فرص عمل منشورة حالياً.")).toBeTruthy();
  });

  it("opens the full Reels feed only when the user selects عرض الكل", () => {
    const { onNavigate } = renderLauncher();
    expect(screen.getByRole("region", { name: "معاينة Reels" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "عرض كل Reels" }));
    expect(onNavigate).toHaveBeenCalledWith("/reels/");
  });

  it("opens public Reels without requiring a session", () => {
    const { onNavigate } = renderLauncher();
    const dock = screen.getByRole("navigation", { name: "التنقل بين تطبيقات أمال" });
    fireEvent.click(within(dock).getByRole("button", { name: "Reels" }));
    expect(onNavigate).toHaveBeenCalledWith("/reels/");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks for sign-in before opening a protected workspace", () => {
    renderLauncher();
    const dock = screen.getByRole("navigation", { name: "التنقل بين تطبيقات أمال" });
    fireEvent.click(within(dock).getByRole("button", { name: "العميل" }));
    expect(screen.getByRole("dialog", { name: "تسجيل الدخول إلى أمال" })).toBeTruthy();
  });

  it("continues to the selected workspace after successful sign-in", () => {
    const { rerender, onAuthenticated, onNavigate } = renderLauncher();
    const dock = screen.getByRole("navigation", { name: "التنقل بين تطبيقات أمال" });
    fireEvent.click(within(dock).getByRole("button", { name: "العميل" }));
    fireEvent.click(screen.getByRole("button", { name: "تسجيل دخول تجريبي" }));
    expect(onAuthenticated).toHaveBeenCalledWith(signedInSession);
    rerender(
      <CoreLauncher
        session={signedInSession}
        sponsored={[]}
        authLoading={false}
        authError=""
        onAuthenticated={onAuthenticated}
        onNavigate={onNavigate}
      />,
    );
    expect(onNavigate).toHaveBeenCalledWith("/customer/");
  });

  it("closes the login dialog and keeps signed-in controls without a welcome heading", () => {
    const { rerender, onAuthenticated, onNavigate } = renderLauncher();
    fireEvent.click(screen.getByRole("button", { name: /دخول/ }));
    expect(screen.getByRole("dialog", { name: "تسجيل الدخول إلى أمال" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "تسجيل دخول تجريبي" }));
    expect(onAuthenticated).toHaveBeenCalledWith(signedInSession);
    expect(screen.queryByRole("dialog", { name: "تسجيل الدخول إلى أمال" })).toBeNull();

    rerender(
      <CoreLauncher
        session={signedInSession}
        sponsored={[]}
        authLoading={false}
        authError=""
        onAuthenticated={onAuthenticated}
        onNavigate={onNavigate}
      />,
    );
    expect(screen.queryByText(/مرحباً عميل اختبار/)).toBeNull();
    expect(screen.getByRole("button", { name: "خروج" })).toBeTruthy();
  });

  it("blocks administrator apps for a regular customer", () => {
    renderLauncher(signedInSession);
    const dock = screen.getByRole("navigation", { name: "التنقل بين تطبيقات أمال" });
    fireEvent.click(within(dock).getByRole("button", { name: /الإدارة/ }));
    expect(screen.getByRole("alert").textContent).toContain("صلاحية");
  });
});
