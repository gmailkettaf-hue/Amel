import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import CoreLauncher from "./CoreLauncher";

const signedInSession = {
  accessToken: "test-access-token",
  tokenType: "Bearer" as const,
  expiresIn: 900,
  user: { id: "customer-1", phone: null, displayName: "عميل اختبار", roles: ["customer"] },
};

vi.mock("@amal/ui", () => ({
  AmalBrandMark: () => <span aria-hidden="true">أ</span>,
  isAdminRole: (roles: string[]) => roles.includes("admin") || roles.includes("super_admin"),
}));

vi.mock("./InstallButton", () => ({ default: () => <button type="button">تثبيت التطبيق</button> }));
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

describe("Android-style Core launcher", () => {
  it("renders the AMAL workspaces as a four-column Android app grid", () => {
    renderLauncher();
    expect(screen.getByRole("navigation", { name: "التطبيقات السريعة" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "العميل" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "الحرفي" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "المؤسسات" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reels" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "المنشورات" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "الإعلانات" })).toBeTruthy();
    expect(document.querySelector(".android-home-grid")).toBeTruthy();
    expect(document.querySelector(".android-wallpaper")).toBeTruthy();
  });

  it("opens public Reels without requiring a session", () => {
    const { onNavigate } = renderLauncher();
    fireEvent.click(screen.getByRole("button", { name: "Reels" }));
    expect(onNavigate).toHaveBeenCalledWith("/reels/");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks for sign-in before opening a protected workspace", () => {
    renderLauncher();
    fireEvent.click(screen.getByRole("button", { name: "العميل" }));
    expect(screen.getByRole("dialog", { name: "تسجيل الدخول إلى أمال" })).toBeTruthy();
  });

  it("continues to the selected workspace after successful sign-in", () => {
    const { rerender, onAuthenticated, onNavigate } = renderLauncher();
    fireEvent.click(screen.getByRole("button", { name: "العميل" }));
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

  it("filters app icons using the Android-style search field", () => {
    renderLauncher();
    fireEvent.change(screen.getByRole("textbox", { name: "ابحث عن تطبيق" }), { target: { value: "إعلانات" } });
    expect(screen.getByRole("button", { name: "الإعلانات" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "المؤسسات" })).toBeNull();
  });

  it("blocks administrator apps for a regular customer", () => {
    renderLauncher(signedInSession);
    fireEvent.click(screen.getByRole("button", { name: "الإدارة" }));
    expect(screen.getByRole("alert").textContent).toContain("صلاحية");
  });
});
