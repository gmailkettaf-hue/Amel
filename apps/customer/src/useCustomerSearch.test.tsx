import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, isStaleSessionRequest } from "@amal/ui";
import { useCustomerSearch } from "./useCustomerSearch";

vi.mock("@amal/ui", () => ({ api: vi.fn(), isStaleSessionRequest: vi.fn(() => false) }));

beforeEach(() => {
  vi.mocked(api).mockReset();
  vi.mocked(isStaleSessionRequest).mockReturnValue(false);
});

describe("useCustomerSearch", () => {
  it("builds a trimmed search request and stores results", async () => {
    const artisans = [{ user_id: "a1", display_name: "حرفي" }];
    vi.mocked(api).mockResolvedValue({ artisans } as never);
    const setBusy = vi.fn();
    const setError = vi.fn();
    const { result } = renderHook(() => useCustomerSearch({ setBusy, setError }));

    await act(async () => {
      result.current.setQuery("  نجار  ");
      result.current.setCommune(" العلمة ");
      result.current.setSearchCategoryId("wood");
    });
    await act(async () => result.current.search());

    expect(api).toHaveBeenCalledWith("/api/v1/artisans?q=%D9%86%D8%AC%D8%A7%D8%B1&commune=%D8%A7%D9%84%D8%B9%D9%84%D9%85%D8%A9&categoryId=wood&limit=30");
    expect(result.current.items).toEqual(artisans);
    expect(result.current.hasSearched).toBe(true);
    expect(setBusy).toHaveBeenLastCalledWith(false);
    expect(setError).toHaveBeenCalledWith("");
  });

  it("does not search a one-character query and supports category-only search", async () => {
    vi.mocked(api).mockResolvedValue({ artisans: [] } as never);
    const { result } = renderHook(() => useCustomerSearch({ setBusy: vi.fn(), setError: vi.fn() }));
    await act(async () => {
      result.current.setQuery(" ن ");
      await result.current.searchByCategory("painting");
    });
    expect(api).toHaveBeenCalledWith("/api/v1/artisans?categoryId=painting&limit=30");
    expect(result.current.searchCategoryId).toBe("painting");
  });

  it("applies only the newest result when searches finish out of order", async () => {
    const resolvers: Array<(value: unknown) => void> = [];
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolvers.push(resolve); }) as never);
    const { result } = renderHook(() => useCustomerSearch({ setBusy: vi.fn(), setError: vi.fn() }));
    let first!: Promise<void>;
    let second!: Promise<void>;
    await act(async () => result.current.setQuery("first"));
    await act(async () => { first = result.current.search(); });
    await act(async () => result.current.setQuery("second"));
    await act(async () => { second = result.current.search(); });
    await act(async () => {
      resolvers[1]({ artisans: [{ user_id: "new", display_name: "Newest" }] });
      await second;
    });
    await act(async () => {
      resolvers[0]({ artisans: [{ user_id: "old", display_name: "Older" }] });
      await first;
    });
    expect(result.current.items).toEqual([{ user_id: "new", display_name: "Newest" }]);
  });

  it("ignores invalidated search results after the customer session ends", async () => {
    let resolveSearch!: (value: unknown) => void;
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolveSearch = resolve; }) as never);
    const setBusy = vi.fn();
    const { result } = renderHook(() => useCustomerSearch({ setBusy, setError: vi.fn() }));
    let pending!: Promise<void>;
    await act(async () => {
      pending = result.current.search();
      result.current.invalidateSearch();
    });
    await act(async () => {
      resolveSearch({ artisans: [{ user_id: "late", display_name: "Late" }] });
      await pending;
    });
    expect(result.current.items).toEqual([]);
    expect(result.current.hasSearched).toBe(false);
  });

  it("ignores stale-session failures and invalidated results", async () => {
    vi.mocked(api).mockRejectedValue(new Error("expired"));
    vi.mocked(isStaleSessionRequest).mockReturnValue(true);
    const setError = vi.fn();
    const { result } = renderHook(() => useCustomerSearch({ setBusy: vi.fn(), setError }));
    await act(async () => result.current.search());
    expect(setError).toHaveBeenCalledWith("");
    expect(setError).toHaveBeenCalledTimes(1);
  });
  it("does not update busy state after the search hook unmounts", async () => {
    let resolveSearch!: (value: unknown) => void;
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolveSearch = resolve; }) as never);
    const setBusy = vi.fn();
    const { result, unmount } = renderHook(() => useCustomerSearch({ setBusy, setError: vi.fn() }));
    let pending!: Promise<void>;
    act(() => { pending = result.current.search(); });
    unmount();
    await act(async () => {
      resolveSearch({ artisans: [] });
      await pending;
    });
    expect(setBusy).toHaveBeenCalledTimes(1);
    expect(setBusy).toHaveBeenCalledWith(true);
  });

});
