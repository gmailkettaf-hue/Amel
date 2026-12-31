import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { api, restoreSession } from "@amal/ui";
import App from "./App";

vi.mock("@amal/ui", async () => ({
  ...(await vi.importActual<typeof import("@amal/ui")>("@amal/ui")),
  getCoreAppUrl: vi.fn(() => "https://amal-core.pages.dev/"),
  api: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
  logout: vi.fn(),
  restoreSession: vi.fn(),
}));

afterEach(() => cleanup());

describe("Advertising session recovery", () => {
  it("shows the session restoration error in the sign-in state", async () => {
    vi.mocked(restoreSession).mockRejectedValue(new Error("refresh unavailable"));
    vi.mocked(api).mockResolvedValue({ campaigns: [], reports: [] } as never);
    render(<App />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("refresh unavailable");
  });


  it("ignores session restoration after the workspace unmounts", async () => {
    let resolveSession!: (value: Awaited<ReturnType<typeof restoreSession>>) => void;
    vi.mocked(restoreSession).mockReturnValue(new Promise(resolve => { resolveSession = resolve; }));
    const { unmount } = render(<App />);
    unmount();
    resolveSession({
      accessToken: "test-token",
      tokenType: "Bearer",
      expiresIn: 900,
      user: { id: "artisan-1", phone: "0550000000", displayName: "حرفي", roles: ["artisan"] },
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(api).not.toHaveBeenCalled();
  });

  it("clears the previous workspace error when signing out", async () => {
    vi.mocked(restoreSession).mockResolvedValue({
      accessToken: "test-token",
      tokenType: "Bearer",
      expiresIn: 900,
      user: { id: "artisan-1", phone: "0550000000", displayName: "حرفي", roles: ["artisan"] },
    });
    vi.mocked(api).mockRejectedValue(new Error("workspace unavailable"));
    render(<App />);
    expect((await screen.findByRole("alert")).textContent).toContain("workspace unavailable");
    screen.getByRole("button", { name: "تسجيل الخروج" }).click();
    expect(await screen.findByRole("link", { name: "المتابعة إلى تسجيل الدخول في Core" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

});
