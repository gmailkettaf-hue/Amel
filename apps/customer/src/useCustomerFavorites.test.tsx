import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, isStaleSessionRequest, runAction } from "@amal/ui";
import { useCustomerFavorites } from "./useCustomerFavorites";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
  runAction: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(api).mockReset();
  vi.mocked(isStaleSessionRequest).mockReturnValue(false);
  vi.mocked(runAction).mockReset();
});

describe("useCustomerFavorites", () => {
  it("loads favorite artisan ids", async () => {
    vi.mocked(api).mockResolvedValue({ favorites: [{ artisan_id: "a1" }, { artisan_id: "a2" }] } as never);
    const { result } = renderHook(() => useCustomerFavorites({ setBusy: vi.fn(), setError: vi.fn() }));
    await act(async () => result.current.loadFavorites());
    expect(result.current.favoriteArtisanIds).toEqual(["a1", "a2"]);
  });

  it("adds and removes favorites based on current membership", async () => {
    vi.mocked(runAction).mockImplementation(async (action, options) => {
      const value = await action();
      await options.onSuccess?.(value);
      return value;
    });
    vi.mocked(api).mockResolvedValue({ favorites: [{ artisan_id: "a1" }] } as never);
    const { result } = renderHook(() => useCustomerFavorites({ setBusy: vi.fn(), setError: vi.fn() }));
    await act(async () => result.current.toggleFavorite("a1"));
    expect(api).toHaveBeenCalledWith("/api/v1/customers/me/favorites/a1", { method: "POST", body: "{}" });
    await act(async () => result.current.toggleFavorite("a1"));
    expect(api).toHaveBeenLastCalledWith("/api/v1/customers/me/favorites/a1", { method: "DELETE", body: undefined });
  });

  it("clears favorites and invalidates outstanding loads", async () => {
    let resolveLoad!: (value: unknown) => void;
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolveLoad = resolve; }) as never);
    const { result } = renderHook(() => useCustomerFavorites({ setBusy: vi.fn(), setError: vi.fn() }));
    let pending!: Promise<void>;
    await act(async () => { pending = result.current.loadFavorites(); });
    await act(async () => {
      result.current.clearFavorites();
      resolveLoad({ favorites: [{ artisan_id: "late" }] });
      await pending;
    });
    expect(result.current.favoriteArtisanIds).toEqual([]);
  });
});
