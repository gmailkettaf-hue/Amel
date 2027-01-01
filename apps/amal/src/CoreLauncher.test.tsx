import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CoreLauncher from "./CoreLauncher";

const { emailRoles, socialRoles } = vi.hoisted(() => ({
  emailRoles: vi.fn(),
  socialRoles: vi.fn(),
}));

vi.mock("@amal/ui", () => ({
  AmalBrandMark: () => null,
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

describe("CoreLauncher authentication", () => {
  beforeEach(() => {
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

    fireEvent.click(screen.getByRole("button", { name: /دخول/ }));

    expect(emailRoles).toHaveBeenLastCalledWith([]);
    expect(socialRoles).toHaveBeenLastCalledWith([]);
  });
});
