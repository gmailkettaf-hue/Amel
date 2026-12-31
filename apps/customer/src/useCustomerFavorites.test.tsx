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

  it("sends only one favorite mutation while the first request is pending", async () => {
    let resolveAction!: (value: unknown) => void;
    vi.mocked(runAction).mockImplementation(action =>
      new Promise(resolve => { resolveAction = async () => resolve(await action()); }) as never,
    );
    const { result } = renderHook(() => useCustomerFavorites({ setBusy: vi.fn(), setError: vi.fn() }));
    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => {
      first = result.current.toggleFavorite("artisan-1");
      second = result.current.toggleFavorite("artisan-1");
    });
    expect(runAction).toHaveBeenCalledTimes(1);
    await act(async () => { resolveAction({}); await Promise.all([first, second]); });
    expect(runAction).toHaveBeenCalledTimes(1);
  });

  it("invalidates an outstanding load when the hook unmounts", async () => {
    let resolveLoad!: (value: unknown) => void;
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolveLoad = resolve; }) as never);
    const setError = vi.fn();
    const { result, unmount } = renderHook(() => useCustomerFavorites({ setBusy: vi.fn(), setError }));
    let pending!: Promise<void>;
    act(() => { pending = result.current.loadFavorites(); });
    unmount();
    await act(async () => { resolveLoad({ favorites: [{ artisan_id: "late" }] }); await pending; });
    expect(setError).not.toHaveBeenCalled();
  });

  it("does not start favorite mutations after unmount", async () => {
    const { result, unmount } = renderHook(() => useCustomerFavorites({ setBusy: vi.fn(), setError: vi.fn() }));
    let pending!: Promise<void>;
    act(() => { pending = result.current.toggleFavorite("artisan-1"); });
    unmount();
    await act(async () => { await pending; });
    expect(runAction).not.toHaveBeenCalled();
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
