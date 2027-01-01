import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CoreLauncher from "./CoreLauncher";

const { emailRoles, socialRoles, api, onNavigate } = vi.hoisted(() => ({
  emailRoles: vi.fn(),
  socialRoles: vi.fn(),
  api: vi.fn(),
  onNavigate: vi.fn(),
}));

const artisans = [
  { user_id: "artisan-1", offering_id: "offer-1", display_name: "أحمد بن صالح", title: "كهربائي", commune: "سطيف", bio: "خبرة في الكهرباء", years_experience: 8, is_available: 1, is_showcase: 0, price_min: 1500, price_max: 3000 },
  { user_id: "artisan-2", offering_id: "offer-2", display_name: "سمير قادري", title: "سباك", commune: "العلمة", bio: null, years_experience: 5, is_available: 1, is_showcase: 0, price_min: 1000, price_max: null },
  { user_id: "artisan-3", offering_id: "offer-3", display_name: "ليلى مراد", title: "خياطة", commune: "سطيف", bio: null, years_experience: 4, is_available: 0, is_showcase: 0, price_min: null, price_max: null },
  { user_id: "artisan-4", offering_id: "offer-4", display_name: "عمر بوزيد", title: "نجار", commune: "عين أرنات", bio: null, years_experience: 11, is_available: 1, is_showcase: 1, price_min: 2500, price_max: null },
];

vi.mock("@amal/ui", () => ({
  AmalBrandMark: () => null,
  api,
  safeMediaUrl: (value: string | null | undefined) => value?.startsWith("/") ? value : undefined,
  EmailPasswordLogin: ({ roles }: { roles: string[] }) => {
    emailRoles(roles);
    return <div data-testid="email-login">الدخول بالبريد الإلكتروني</div>;
  },
  SocialAuthButtons: ({ roles, providers }: { roles: string[]; providers?: string[] }) => {
    socialRoles(roles, providers);
    return <div data-testid="social-login">Google</div>;
  },
  isAdminRole: (roles: string[]) => roles.includes("admin") || roles.includes("super_admin"),
  logout: vi.fn(),
}));

vi.mock("./InstallButton", () => ({ default: () => null }));

afterEach(() => cleanup());

describe("CoreLauncher artisan-first home", () => {
  beforeEach(() => {
    api.mockImplementation(async (path: string) => {
      if (path === "/api/v1/catalog/categories") {
        return { categories: [{ id: "01J00000000000000000000000", nameAr: "كهرباء" }] };
      }
      if (String(path).startsWith("/api/v1/artisans?")) return { artisans };
      if (String(path).endsWith("/profile")) {
        return {
          artisan: {
            user_id: "artisan-1",
            display_name: "أحمد بن صالح",
            bio: "حرفي متخصص في الكهرباء المنزلية.",
            commune: "سطيف",
            years_experience: 8,
            is_available: 1,
          },
          offerings: [{ offering_id: "offer-1", title: "تركيب وصيانة كهربائية", description: "خدمات منزلية", price_min: 1500, price_max: 3000 }],
        };
      }
      return { items: [] };
    });
    emailRoles.mockClear();
    socialRoles.mockClear();
    onNavigate.mockClear();
  });

  it("shows a four-column artisan directory and keeps browsing public", async () => {
    render(<CoreLauncher session={null} sponsored={[]} authLoading={false} authError="" onAuthenticated={vi.fn()} onNavigate={onNavigate} />);

    expect(screen.getByRole("navigation", { name: "التنقل الرئيسي" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "الرئيسية" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "الفئات" })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("button", { name: "ملف أحمد بن صالح، كهربائي" })).toBeTruthy());
    expect(screen.getByRole("button", { name: "ملف سمير قادري، سباك" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "ملف ليلى مراد، خياطة" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "ملف عمر بوزيد، نجار" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "الطلبات" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "حسابي" })).toBeTruthy();
  });

  it("opens the artisan profile in an accessible detail dialog", async () => {
    render(<CoreLauncher session={null} sponsored={[]} authLoading={false} authError="" onAuthenticated={vi.fn()} onNavigate={onNavigate} />);

    await waitFor(() => expect(screen.getByRole("button", { name: "ملف أحمد بن صالح، كهربائي" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "ملف أحمد بن صالح، كهربائي" }));

    await waitFor(() => expect(screen.getByRole("dialog", { name: "ملف الحرفي أحمد بن صالح" })).toBeTruthy());
    expect(screen.getByText("حرفي متخصص في الكهرباء المنزلية.")).toBeTruthy();
    expect(screen.getByText("تركيب وصيانة كهربائية")).toBeTruthy();
  });

  it("opens one unified glass login dialog with the official Google control", async () => {
    render(<CoreLauncher session={null} sponsored={[]} authLoading={false} authError="" onAuthenticated={vi.fn()} onNavigate={onNavigate} />);

    fireEvent.click(screen.getByRole("button", { name: "دخول" }));
    expect(screen.getByRole("dialog", { name: "تسجيل الدخول إلى أمال" })).toBeTruthy();
    expect(screen.getByTestId("email-login")).toBeTruthy();
    expect(screen.getByTestId("social-login")).toBeTruthy();
    expect(emailRoles).toHaveBeenLastCalledWith([]);
    expect(socialRoles).toHaveBeenLastCalledWith([], ["google"]);
  });

  it("loads categories and applies a category filter", async () => {
    render(<CoreLauncher session={null} sponsored={[]} authLoading={false} authError="" onAuthenticated={vi.fn()} onNavigate={onNavigate} />);

    fireEvent.click(screen.getByRole("button", { name: "الفئات" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /كهرباء/ })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /كهرباء/ }));
    await waitFor(() => expect(api).toHaveBeenCalledWith(expect.stringContaining("categoryId=01J00000000000000000000000")));
  });

  it("routes requests and account to the correct workspace after authentication", async () => {
    const onAuthenticated = vi.fn();
    const session = {
      accessToken: "access",
      tokenType: "Bearer" as const,
      expiresIn: 900,
      user: { id: "artisan-1", phone: null, displayName: "حرفي", roles: ["artisan"] },
    };
    const { rerender } = render(<CoreLauncher session={null} sponsored={[]} authLoading={false} authError="" onAuthenticated={onAuthenticated} onNavigate={onNavigate} />);

    fireEvent.click(screen.getByRole("button", { name: "حسابي" }));
    expect(screen.getByRole("dialog", { name: "تسجيل الدخول إلى أمال" })).toBeTruthy();

    rerender(<CoreLauncher session={session} sponsored={[]} authLoading={false} authError="" onAuthenticated={onAuthenticated} onNavigate={onNavigate} />);
    await waitFor(() => expect(onNavigate).toHaveBeenCalledWith("/artisan/"));
  });
});
