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

describe("Reels session recovery", () => {
  it("surfaces a session restoration failure without waiting for the feed", async () => {
    vi.mocked(restoreSession).mockRejectedValue(new Error("refresh unavailable"));
    vi.mocked(api).mockReturnValue(new Promise(() => {}) as never);
    render(<App />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("refresh unavailable");
  });


  it("does not restore a session or load following after the viewer unmounts", async () => {
    let resolveSession!: (value: Awaited<ReturnType<typeof restoreSession>>) => void;
    vi.mocked(restoreSession).mockReturnValue(new Promise(resolve => { resolveSession = resolve; }));
    vi.mocked(api).mockReturnValue(new Promise(() => {}) as never);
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
    expect(api).toHaveBeenCalledTimes(2);
    expect(api).toHaveBeenCalledWith("/api/v1/advertising/inventory?surface=reels");
    expect(api).toHaveBeenCalledWith(expect.stringMatching("/api/v1/reels/feed"));
  });

  it("clears a feed error when the viewer signs out", async () => {
    vi.mocked(restoreSession).mockResolvedValue({
      accessToken: "test-token",
      tokenType: "Bearer",
      expiresIn: 900,
      user: { id: "artisan-1", phone: "0550000000", displayName: "حرفي", roles: ["artisan"] },
    });
    vi.mocked(api).mockRejectedValue(new Error("feed unavailable"));
    render(<App />);
    expect((await screen.findByRole("alert")).textContent).toContain("feed unavailable");
    screen.getByRole("button", { name: "تسجيل الخروج" }).click();
    expect(await screen.findByRole("button", { name: "دخول الحساب" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

});
