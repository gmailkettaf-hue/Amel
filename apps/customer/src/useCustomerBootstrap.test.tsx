import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, logout, restoreSession } from "@amal/ui";
import { useCustomerBootstrap } from "./useCustomerBootstrap";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  logout: vi.fn(),
  restoreSession: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
}));

const customerSession = {
  accessToken: "access",
  tokenType: "Bearer",
  expiresIn: 900,
  user: { id: "customer-1", phone: null, displayName: "Customer", roles: ["customer"] },
};

beforeEach(() => {
  vi.mocked(api).mockReset().mockResolvedValue({ categories: [] } as never);
  vi.mocked(logout).mockReset().mockResolvedValue(undefined);
  vi.mocked(restoreSession).mockReset().mockResolvedValue(null);
});

describe("useCustomerBootstrap", () => {
  it("restores a customer session and loads requests and public categories", async () => {
    const actions = {
      loadRequests: vi.fn(),
      setCategories: vi.fn(),
      setError: vi.fn(),
      setSession: vi.fn(),
    };
    vi.mocked(restoreSession).mockResolvedValue(customerSession as never);

    renderHook(() => useCustomerBootstrap(actions));

    await waitFor(() => {
      expect(actions.setSession).toHaveBeenCalledWith(customerSession);
      expect(actions.loadRequests).toHaveBeenCalledOnce();
      expect(actions.setCategories).toHaveBeenCalledWith([]);
    });
    expect(logout).not.toHaveBeenCalled();
  });

  it("logs out a restored session without the customer role", async () => {
    const actions = {
      loadRequests: vi.fn(),
      setCategories: vi.fn(),
      setError: vi.fn(),
      setSession: vi.fn(),
    };
    vi.mocked(restoreSession).mockResolvedValue({
      ...customerSession,
      user: { ...customerSession.user, roles: ["artisan"] },
    } as never);

    renderHook(() => useCustomerBootstrap(actions));

    await waitFor(() => expect(logout).toHaveBeenCalledOnce());
    expect(actions.setSession).not.toHaveBeenCalled();
    expect(actions.loadRequests).not.toHaveBeenCalled();
    await waitFor(() => expect(actions.setCategories).toHaveBeenCalledWith([]));
  });

  it("ignores a session restore that resolves after unmount", async () => {
    let resolveRestore: ((value: unknown) => void) | undefined;
    vi.mocked(restoreSession).mockReturnValue(
      new Promise(resolve => {
        resolveRestore = resolve;
      }) as never,
    );
    const actions = {
      loadRequests: vi.fn(),
      setCategories: vi.fn(),
      setError: vi.fn(),
      setSession: vi.fn(),
    };
    const { unmount } = renderHook(() => useCustomerBootstrap(actions));

    unmount();
    resolveRestore?.(customerSession);
    await Promise.resolve();
    await Promise.resolve();

    expect(actions.setSession).not.toHaveBeenCalled();
    expect(actions.loadRequests).not.toHaveBeenCalled();
    expect(api).not.toHaveBeenCalled();
  });
});
