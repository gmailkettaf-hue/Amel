import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { api, restoreSession } from "@amal/ui";
import App from "./App";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  getAmalAppUrl: (app: string) => `https://amal-${app}.pages.dev/`,
  isAdminRole: (roles: string[]) => roles.includes("admin"),
  AmalAppNavigation: () => null,
  AmalBrandMark: () => null,
  EmailPasswordLogin: () => null,
  SocialAuthButtons: () => null,
  restoreSession: vi.fn(),
  safeHttpUrl: (value: string | null | undefined) => value ?? undefined,
  logout: vi.fn(),
}));
vi.mock("./InstallButton", () => ({ default: () => null }));
vi.mock("./UnifiedWorkspace", () => ({ default: () => null }));

afterEach(() => cleanup());

describe("Core session recovery", () => {
  it("shows a recoverable error when session restoration fails", async () => {
    vi.mocked(restoreSession).mockRejectedValue(new Error("refresh unavailable"));
    vi.mocked(api).mockResolvedValue({ items: [] } as never);
    render(<App />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("refresh unavailable");
  });

  it("redirects a direct workspace URL to the Core launcher", async () => {
    window.history.replaceState({}, "", "/reels/");
    vi.mocked(restoreSession).mockResolvedValue(null);
    vi.mocked(api).mockResolvedValue({ items: [] } as never);
    render(<App />);
    expect(await screen.findByRole("heading", { name: /كل أمال/ })).toBeTruthy();
    expect(window.location.pathname).toBe("/");
  });

  it("allows public Reels when entered through Core navigation", async () => {
    window.history.replaceState({ amalCoreWorkspaceNavigation: true }, "", "/reels/");
    vi.mocked(restoreSession).mockResolvedValue(null);
    vi.mocked(api).mockResolvedValue({ items: [] } as never);
    render(<App />);
    expect(await screen.findByText("منصة واحدة · تجربة متصلة")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: /كل أمال/ })).toBeNull();
  });
});
