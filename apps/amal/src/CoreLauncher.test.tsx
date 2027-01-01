import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CoreLauncher from "./CoreLauncher";

const { emailRoles, socialRoles, api } = vi.hoisted(() => ({
  emailRoles: vi.fn(),
  socialRoles: vi.fn(),
  api: vi.fn(),
}));

vi.mock("@amal/ui", () => ({
  AmalBrandMark: () => null,
  api,
  safeMediaUrl: (value: string | null | undefined) => value?.startsWith("/") ? value : undefined,
  EmailPasswordLogin: ({ roles }: { roles: string[] }) => {
    emailRoles(roles);
    return null;
  },
  SocialAuthButtons: ({ roles }: { roles: string[] }) => {
    socialRoles(roles);
    return null;
  },
  isAdminRole: (roles: string[]) => roles.includes("admin") || roles.includes("super_admin"),
  logout: vi.fn(),
}));

vi.mock("./InstallButton", () => ({ default: () => null }));
vi.mock("./SponsoredDisplay", () => ({ SponsoredDisplay: () => null }));

afterEach(() => cleanup());

describe("CoreLauncher authentication", () => {
  beforeEach(() => {
    api.mockResolvedValue({ items: [] });
    emailRoles.mockClear();
    socialRoles.mockClear();
  });

  it("authenticates existing accounts without requiring the customer role", () => {
    render(
      <CoreLauncher
        session={null}
        sponsored={[]}
        authLoading={false}
        authError=""
        onAuthenticated={vi.fn()}
        onNavigate={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "دخول" }));

    expect(emailRoles).toHaveBeenLastCalledWith([]);
    expect(socialRoles).toHaveBeenLastCalledWith([]);
  });
  it("opens the requested artisan workspace after successful artisan authentication", async () => {
    const onNavigate = vi.fn();
    const props = {
      session: null,
      sponsored: [],
      authLoading: false,
      authError: "",
      onAuthenticated: vi.fn(),
      onNavigate,
    };
    const { rerender } = render(<CoreLauncher {...props} />);

    fireEvent.click(screen.getByRole("button", { name: "الحرفي — يتطلب تسجيل الدخول أو صلاحية مناسبة" }));
    expect(onNavigate).not.toHaveBeenCalled();

    rerender(
      <CoreLauncher
        {...props}
        session={{
          accessToken: "access",
          tokenType: "Bearer",
          expiresIn: 900,
          user: { id: "artisan-1", phone: "0550000000", displayName: "حرفي", roles: ["artisan"] },
        }}
      />,
    );

    await vi.waitFor(() => expect(onNavigate).toHaveBeenCalledWith("/artisan/"));
  });

  it("shows all workspace entries in the bottom app dock", () => {
    render(
      <CoreLauncher
        session={null}
        sponsored={[]}
        authLoading={false}
        authError=""
        onAuthenticated={vi.fn()}
        onNavigate={vi.fn()}
      />,
    );

    const dock = screen.getByRole("navigation", { name: "التنقل بين تطبيقات أمال" });
    expect(dock.querySelectorAll("button")).toHaveLength(7);
    expect(screen.getByRole("button", { name: "Reels" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "المؤسسات — يتطلب تسجيل الدخول أو صلاحية مناسبة" })).toBeTruthy();
  });

});
