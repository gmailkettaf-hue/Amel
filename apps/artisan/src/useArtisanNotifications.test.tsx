import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "@amal/ui";
import { useArtisanNotifications } from "./useArtisanNotifications";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
}));

afterEach(() => vi.clearAllMocks());

describe("useArtisanNotifications", () => {
  it("marks an unread notification once and decrements the count once", async () => {
    let resolveRead!: () => void;
    vi.mocked(api).mockImplementation(() =>
      new Promise(resolve => { resolveRead = () => resolve({}); }) as never,
    );
    const { result } = renderHook(() => useArtisanNotifications({ setError: vi.fn() }));
    act(() => {
      result.current.setNotifications([{
        id: "notice-1", type: "request", title: "طلب", body: "طلب جديد",
        read_at: null, created_at: 1,
      }]);
      result.current.setUnreadNotificationCount(1);
    });
    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => {
      first = result.current.markNotificationRead("notice-1");
      second = result.current.markNotificationRead("notice-1");
    });
    expect(api).toHaveBeenCalledTimes(1);
    await act(async () => { resolveRead(); await Promise.all([first, second]); });
    await waitFor(() => expect(result.current.unreadNotificationCount).toBe(0));
    expect(result.current.notifications[0].read_at).not.toBeNull();
  });

  it("does not restore notification state after reset", async () => {
    let resolveRead!: () => void;
    vi.mocked(api).mockImplementation(() =>
      new Promise(resolve => { resolveRead = () => resolve({}); }) as never,
    );
    const setError = vi.fn();
    const { result } = renderHook(() => useArtisanNotifications({ setError }));
    act(() => {
      result.current.setNotifications([{
        id: "notice-2", type: "request", title: "طلب", body: "طلب جديد",
        read_at: null, created_at: 1,
      }]);
      result.current.setUnreadNotificationCount(1);
    });
    let pending!: Promise<void>;
    act(() => { pending = result.current.markNotificationRead("notice-2"); });
    act(() => { result.current.reset(); });
    await act(async () => { resolveRead(); await pending; });
    expect(result.current.notifications).toEqual([]);
    expect(result.current.unreadNotificationCount).toBe(0);
    expect(setError).not.toHaveBeenCalled();
  });

  it("does not start a read for a missing or already-read notification", async () => {
    const { result } = renderHook(() => useArtisanNotifications({ setError: vi.fn() }));
    act(() => result.current.setNotifications([{
      id: "read", type: "request", title: "طلب", body: "مقروء",
      read_at: 2, created_at: 1,
    }]));
    await act(async () => {
      await result.current.markNotificationRead("missing");
      await result.current.markNotificationRead("read");
    });
    expect(api).not.toHaveBeenCalled();
  });
  it("allows a new lifecycle to read the same notice while an old read is pending", async () => {
    const resolvers: Array<() => void> = [];
    vi.mocked(api).mockImplementation(() =>
      new Promise(resolve => { resolvers.push(() => resolve({})); }) as never,
    );
    const { result } = renderHook(() => useArtisanNotifications({ setError: vi.fn() }));
    act(() => {
      result.current.setNotifications([{
        id: "notice-3", type: "request", title: "طلب", body: "طلب جديد",
        read_at: null, created_at: 1,
      }]);
      result.current.setUnreadNotificationCount(1);
    });
    let oldRead!: Promise<void>;
    act(() => { oldRead = result.current.markNotificationRead("notice-3"); });
    act(() => { result.current.reset(); });
    act(() => {
      result.current.setNotifications([{
        id: "notice-3", type: "request", title: "طلب", body: "طلب جديد",
        read_at: null, created_at: 2,
      }]);
      result.current.setUnreadNotificationCount(1);
    });
    let newRead!: Promise<void>;
    act(() => { newRead = result.current.markNotificationRead("notice-3"); });
    expect(api).toHaveBeenCalledTimes(2);
    await act(async () => { resolvers[0](); await oldRead; });
    await act(async () => { resolvers[1](); await newRead; });
    expect(result.current.unreadNotificationCount).toBe(0);
    expect(result.current.notifications[0].read_at).not.toBeNull();
  });

  it("does not start a read or report an error after unmount", async () => {
    let rejectRead!: (error: Error) => void;
    vi.mocked(api).mockImplementation(() =>
      new Promise((_, reject) => { rejectRead = reject; }) as never,
    );
    const setError = vi.fn();
    const { result, unmount } = renderHook(() => useArtisanNotifications({ setError }));
    act(() => result.current.setNotifications([{
      id: "notice-4", type: "request", title: "طلب", body: "طلب جديد",
      read_at: null, created_at: 1,
    }]));
    let pending!: Promise<void>;
    act(() => { pending = result.current.markNotificationRead("notice-4"); });
    unmount();
    await act(async () => { rejectRead(new Error("late failure")); await pending; });
    await act(async () => { await result.current.markNotificationRead("notice-4"); });
    expect(api).toHaveBeenCalledTimes(1);
    expect(setError).not.toHaveBeenCalled();
  });

});
