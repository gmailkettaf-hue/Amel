import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, logout, restoreSession, runAction, type AmalSession } from "@amal/ui";
import { useAdminDashboard } from "./useAdminDashboard";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  logout: vi.fn(),
  restoreSession: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
  runAction: vi.fn(),
}));

const adminSession: AmalSession = {
  accessToken: "access",
  tokenType: "Bearer",
  expiresIn: 900,
  user: { id: "admin-1", phone: "0550000000", displayName: "مشرف", roles: ["admin"] },
};

beforeEach(() => {
  vi.mocked(api).mockReset();
  vi.mocked(logout).mockReset();
  vi.mocked(restoreSession).mockResolvedValue(null);
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
});

afterEach(() => vi.restoreAllMocks());

describe("useAdminDashboard", () => {
  it("keeps an unauthenticated dashboard signed out", async () => {
    const { result } = renderHook(() => useAdminDashboard());
    await waitFor(() => expect(result.current.busy).toBe(false));
    expect(result.current.session).toBeNull();
    expect(result.current.error).toBe("");
    expect(result.current.view).toBe("overview");
  });

  it("rejects a restored non-admin account", async () => {
    vi.mocked(restoreSession).mockResolvedValue({
      ...adminSession,
      user: { ...adminSession.user, roles: ["customer"] },
    });
    renderHook(() => useAdminDashboard());
    await waitFor(() => expect(logout).toHaveBeenCalledOnce());
  });

  it("does not start session handling after the dashboard unmounts", async () => {
    let resolveSession!: (value: AmalSession) => void;
    vi.mocked(restoreSession).mockReturnValue(new Promise(resolve => { resolveSession = resolve; }));
    const { unmount } = renderHook(() => useAdminDashboard());
    unmount();
    resolveSession(adminSession);
    await Promise.resolve();
    await Promise.resolve();
    expect(api).not.toHaveBeenCalled();
    expect(logout).not.toHaveBeenCalled();
  });

  it("clears busy and partial-error state when signing out", async () => {
    const { result } = renderHook(() => useAdminDashboard());
    vi.mocked(api).mockImplementation(() => new Promise(() => undefined) as never);
    await act(async () => {
      void result.current.load();
      await result.current.signOut();
    });
    expect(result.current.busy).toBe(false);
    expect(result.current.partialErrors).toEqual([]);
  });

  it("navigates between admin sections and computes section visibility", async () => {
    const { result } = renderHook(() => useAdminDashboard());
    await act(async () => result.current.go("catalog"));
    expect(result.current.view).toBe("catalog");
    expect(result.current.vc("catalog")).toBe("");
    expect(result.current.vc("ops")).toBe(" app-view-hidden");
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
  });
  it("does not start dashboard loading after unmount", async () => {
    const { result, unmount } = renderHook(() => useAdminDashboard());
    const load = result.current.load;
    unmount();

    await act(async () => { await load(); });

    expect(api).not.toHaveBeenCalled();
  });

  it("invalidates a pending admin mutation before awaiting logout", async () => {
    const { result } = renderHook(() => useAdminDashboard());
    let shouldUpdate: (() => boolean) | undefined;
    vi.mocked(runAction).mockImplementation((async (_action, options) => {
      shouldUpdate = options.shouldUpdate;
      await new Promise<void>(() => undefined);
    }) as typeof runAction);
    act(() => { void result.current.decide("case-1", "resolved"); });
    expect(shouldUpdate?.()).toBe(true);
    vi.mocked(logout).mockImplementation(async () => {
      expect(shouldUpdate?.()).toBe(false);
    });
    await act(async () => { await result.current.signOut(); });
    expect(logout).toHaveBeenCalledOnce();
  });

});
