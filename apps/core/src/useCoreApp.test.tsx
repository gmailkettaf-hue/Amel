import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, restoreSession, type AmalSession } from "@amal/ui";
import { useCoreApp } from "./useCoreApp";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  getAmalAppUrl: (app: string) => window.location.origin + "/" + app + "/",
  restoreSession: vi.fn(),
  isAdminRole: (roles: string[]) => roles.includes("admin") || roles.includes("super_admin"),
}));

const customerSession: AmalSession = {
  accessToken: "access",
  tokenType: "Bearer",
  expiresIn: 900,
  user: { id: "customer-1", phone: "0550000000", displayName: "زبون", roles: ["customer"] },
};

beforeEach(() => {
  window.history.replaceState({}, "", "/");
  vi.mocked(restoreSession).mockResolvedValue(null);
  vi.mocked(api).mockResolvedValue({ items: [] } as never);
});

afterEach(() => vi.restoreAllMocks());

describe("useCoreApp", () => {
  it("restores a session and derives the current workspace from the URL", async () => {
    window.history.replaceState({}, "", "/customer");
    vi.mocked(restoreSession).mockResolvedValue(customerSession);
    const { result } = renderHook(() => useCoreApp());
    await waitFor(() => expect(result.current.session).toEqual(customerSession));
    expect(result.current.activeApp).toBe("customer");
    expect(result.current.authLoading).toBe(false);
  });

  it("navigates to a workspace and writes the complete destination to browser history", async () => {
    const pushState = vi.spyOn(window.history, "pushState");
    const { result } = renderHook(() => useCoreApp());
    await act(async () => result.current.navigateToWorkspace("artisan", "/profile", "?tab=work", "#top"));
    expect(result.current.activeApp).toBe("artisan");
    expect(pushState).toHaveBeenCalledOnce();
    expect(String(pushState.mock.calls[0]?.[2])).toBe(`${window.location.origin}/artisan/profile?tab=work#top`);
  });

  it("allows public artisan directory navigation without a session", async () => {
    const { result } = renderHook(() => useCoreApp());
    await act(async () => result.current.continueToDestination("/customer/", null));
    expect(result.current.activeApp).toBe("customer");
    expect(window.location.pathname).toBe("/customer/");
    expect(result.current.authError).toBe("");
  });

  it("routes an authenticated customer internally without a cross-origin handoff", async () => {
    const { result } = renderHook(() => useCoreApp());
    await act(async () => result.current.continueToDestination("https://amal-customer.pages.dev/requests?status=open#latest", customerSession));
    expect(result.current.activeApp).toBe("customer");
    expect(window.location.pathname).toBe("/customer/requests");
    expect(window.location.search).toBe("?status=open");
    expect(window.location.hash).toBe("#latest");
    expect(result.current.authError).toBe("");
  });

  it("resolves a workspace path on a shared origin instead of treating the whole origin as one app", async () => {
    const { result } = renderHook(() => useCoreApp());
    await act(async () => result.current.continueToDestination(window.location.origin + "/reels/", customerSession));
    expect(result.current.activeApp).toBe("reels");
    expect(window.location.pathname).toBe("/reels/");
    expect(result.current.authError).toBe("");
  });

  it("keeps the shared Core root mapped to the home screen", async () => {
    const { result } = renderHook(() => useCoreApp());
    await act(async () => result.current.continueToDestination(window.location.origin + "/", customerSession));
    expect(result.current.activeApp).toBeNull();
    expect(window.location.pathname).toBe("/");
    expect(result.current.authError).toBe("");
  });

  it("routes organization workspaces on the same origin", async () => {
    const { result } = renderHook(() => useCoreApp());
    await act(async () => result.current.continueToDestination("/organization/members", customerSession));
    expect(result.current.activeApp).toBe("organization");
    expect(window.location.pathname).toBe("/organization/members");
    expect(result.current.authError).toBe("");
  });

  it("preserves a login return target and restores it after authentication", async () => {
    const returnTo = "https://amal-customer.pages.dev/requests?status=open";
    window.history.replaceState({}, "", `/?returnTo=${encodeURIComponent(returnTo)}`);
    const { result } = renderHook(() => useCoreApp());
    await act(async () => result.current.continueToDestination(window.location.href, null));
    expect(window.location.pathname).toBe("/");
    expect(new URLSearchParams(window.location.search).get("returnTo")).toBe(returnTo);

    await act(async () => result.current.onAuthenticated(customerSession));
    expect(result.current.activeApp).toBe("customer");
    expect(window.location.pathname).toBe("/customer/requests");
    expect(window.location.search).toBe("?status=open");
  });

  it("rejects workspace-looking paths on untrusted external origins", async () => {
    const { result } = renderHook(() => useCoreApp());
    await act(async () => result.current.continueToDestination("https://example.invalid/customer/", customerSession));
    expect(result.current.authError).toContain("لا يملك صلاحية");
    expect(result.current.activeApp).toBeNull();
  });

  it("rejects an insecure external destination and reports a permission error", async () => {
    const { result } = renderHook(() => useCoreApp());
    await act(async () => result.current.continueToDestination("http://amal-customer.pages.dev/", customerSession));
    expect(result.current.authError).toContain("لا يملك صلاحية");
    expect(result.current.activeApp).toBeNull();
  });

  it("keeps public Reels open when an unauthenticated session is cleared", async () => {
    window.history.replaceState({}, "", "/reels/");
    const { result } = renderHook(() => useCoreApp());
    await act(async () => window.dispatchEvent(new Event("amal:session-cleared")));
    expect(result.current.session).toBeNull();
    expect(result.current.activeApp).toBe("reels");
    expect(window.location.pathname).toBe("/reels/");
  });
  it("clears the session restoration timeout when the core app unmounts", () => {
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    const { unmount } = renderHook(() => useCoreApp());

    unmount();

    expect(clearTimeoutSpy).toHaveBeenCalledOnce();
  });

});
