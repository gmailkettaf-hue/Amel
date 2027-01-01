import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import CoreLauncher from "./CoreLauncher";

const { mockApi, emailLogin } = vi.hoisted(() => ({
  mockApi: vi.fn(),
  emailLogin: vi.fn(),
}));
const signedInSession = {
  accessToken: "e2e-access-token",
  tokenType: "Bearer" as const,
  expiresIn: 900,
  user: { id: "artisan-1", phone: null, displayName: "حرفي اختبار", roles: ["customer"] },
};

vi.mock("@amal/ui", () => ({
  api: mockApi,
  safeMediaUrl: (value: string | null | undefined) => value?.startsWith("/") ? value : undefined,
  isAdminRole: (roles: string[]) => roles.includes("admin") || roles.includes("super_admin"),
  AmalBrandMark: () => null,
  EmailPasswordLogin: ({ onAuthenticated }: { onAuthenticated: (session: typeof signedInSession) => void }) => (
    <button type="button" onClick={() => { emailLogin(); onAuthenticated(signedInSession); }}>تسجيل دخول تجريبي</button>
  ),
  SocialAuthButtons: () => <div data-testid="google-login">Google الرسمي</div>,
  logout: vi.fn(),
}));

vi.mock("./InstallButton", () => ({ default: () => null }));

afterEach(() => cleanup());

describe("Android-style Core launcher", () => {
  beforeEach(() => {
    mockApi.mockImplementation(async (path: string) => {
      if (path === "/api/v1/catalog/categories") {
        return { categories: [{ id: "01J00000000000000000000000", nameAr: "كهرباء" }] };
      }
      if (String(path).startsWith("/api/v1/artisans?")) {
        return {
          artisans: [
            { user_id: "artisan-1", offering_id: "offer-1", display_name: "أحمد بن صالح", title: "كهربائي", commune: "سطيف", bio: "خبرة كهرباء", years_experience: 8, is_available: 1, is_showcase: 0, price_min: 1500, price_max: 3000 },
            { user_id: "artisan-2", offering_id: "offer-2", display_name: "سمير قادري", title: "سباك", commune: "العلمة", bio: null, years_experience: 5, is_available: 1, is_showcase: 0, price_min: 1000, price_max: null },
            { user_id: "artisan-3", offering_id: "offer-3", display_name: "ليلى مراد", title: "خياطة", commune: "سطيف", bio: null, years_experience: 4, is_available: 0, is_showcase: 0, price_min: null, price_max: null },
            { user_id: "artisan-4", offering_id: "offer-4", display_name: "عمر بوزيد", title: "نجار", commune: "عين أرنات", bio: null, years_experience: 11, is_available: 1, is_showcase: 1, price_min: 2500, price_max: null },
          ],
          hasMore: false,
          nextOffset: 4,
        };
      }
      if (String(path).endsWith("/profile")) {
        return {
          artisan: { user_id: "artisan-1", display_name: "أحمد بن صالح", bio: "حرفي متخصص في الكهرباء المنزلية.", commune: "سطيف", years_experience: 8, is_available: 1 },
          offerings: [{ offering_id: "offer-1", title: "تركيب وصيانة كهربائية", description: "خدمات منزلية", price_min: 1500, price_max: 3000 }],
        };
      }
      return { items: [] };
    });
    emailLogin.mockClear();
  });

  const renderLauncher = (session = null, onAuthenticated = vi.fn(), onNavigate = vi.fn()) => render(
    <CoreLauncher
      session={session}
      sponsored={[]}
      authLoading={false}
      authError=""
      onAuthenticated={onAuthenticated}
      onNavigate={onNavigate}
    />,
  );

  it("shows public artisan icons in a four-column directory without login", async () => {
    renderLauncher();
    expect(screen.getByRole("navigation", { name: "التنقل الرئيسي" })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("button", { name: "ملف أحمد بن صالح، كهربائي" })).toBeTruthy());
    expect(screen.getByRole("button", { name: "ملف سمير قادري، سباك" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "ملف ليلى مراد، خياطة" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "ملف عمر بوزيد، نجار" })).toBeTruthy();
    expect(document.querySelector(".android-artisan-grid")).toBeTruthy();
  });

  it("opens an artisan profile as an animated detail dialog", async () => {
    renderLauncher();
    await waitFor(() => expect(screen.getByRole("button", { name: "ملف أحمد بن صالح، كهربائي" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "ملف أحمد بن صالح، كهربائي" }));
    await waitFor(() => expect(screen.getByRole("dialog", { name: "ملف الحرفي أحمد بن صالح" })).toBeTruthy());
    expect(screen.getByText("حرفي متخصص في الكهرباء المنزلية.")).toBeTruthy();
    expect(screen.getByText("تركيب وصيانة كهربائية")).toBeTruthy();
  });

  it("shows categories from the bottom dock and filters artisans", async () => {
    renderLauncher();
    fireEvent.click(screen.getByRole("button", { name: "الفئات" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "فئة كهرباء" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "فئة كهرباء" }));
    await waitFor(() => expect(mockApi).toHaveBeenCalledWith(expect.stringContaining("categoryId=01J00000000000000000000000")));
  });

  it("opens one glass login dialog with email and official Google sign-in", async () => {
    renderLauncher();
    fireEvent.click(screen.getByRole("button", { name: "حسابي" }));
    expect(screen.getByRole("dialog", { name: "تسجيل الدخول إلى أمال" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "تسجيل دخول تجريبي" })).toBeTruthy();
    expect(screen.getByTestId("google-login")).toBeTruthy();
  });

  it("routes requests to the signed-in customer workspace after authentication", async () => {
    const onAuthenticated = vi.fn();
    const onNavigate = vi.fn();
    const { rerender } = renderLauncher(null, onAuthenticated, onNavigate);
    fireEvent.click(screen.getByRole("button", { name: "الطلبات" }));
    expect(screen.getByRole("dialog", { name: "تسجيل الدخول إلى أمال" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "تسجيل دخول تجريبي" }));
    expect(onAuthenticated).toHaveBeenCalledWith(signedInSession);
    rerender(
      <CoreLauncher session={signedInSession} sponsored={[]} authLoading={false} authError="" onAuthenticated={onAuthenticated} onNavigate={onNavigate} />,
    );
    await waitFor(() => expect(onNavigate).toHaveBeenCalledWith("/customer/"));
  });
});
