import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, isStaleSessionRequest } from "@amal/ui";
import { useCustomerNotifications } from "./useCustomerNotifications";

vi.mock("@amal/ui", () => ({ api: vi.fn(), isStaleSessionRequest: vi.fn(() => false) }));

beforeEach(() => {
  vi.mocked(api).mockReset();
  vi.mocked(isStaleSessionRequest).mockReturnValue(false);
});

describe("useCustomerNotifications", () => {
  it("loads notifications and unread count together", async () => {
    const notification = { id: "n1", type: "message", title: "رسالة", body: "جديدة", read_at: null, created_at: 1 };
    vi.mocked(api)
      .mockResolvedValueOnce({ notifications: [notification] } as never)
      .mockResolvedValueOnce({ count: 1 } as never);
    const onError = vi.fn();
    const { result } = renderHook(() => useCustomerNotifications(onError));

    await act(async () => result.current.loadNotifications());

    expect(result.current.notifications).toEqual([notification]);
    expect(result.current.unreadNotificationCount).toBe(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it("marks an unread notification as read and decrements the counter once", async () => {
    vi.mocked(api).mockResolvedValue({} as never);
    const { result } = renderHook(() => useCustomerNotifications(vi.fn()));
    await act(async () => {
      result.current.setNotifications([{ id: "n1", type: "message", title: "رسالة", body: "نص", read_at: null, created_at: 1 }]);
      result.current.setUnreadNotificationCount(2);
    });

    await act(async () => result.current.markNotificationRead("n1"));

    expect(api).toHaveBeenCalledWith("/api/v1/notifications/n1/read", { method: "PATCH" });
    expect(result.current.notifications[0].read_at).toEqual(expect.any(Number));
    expect(result.current.unreadNotificationCount).toBe(1);
  });

  it("deduplicates concurrent read requests for the same notification", async () => {
    let resolveRead!: (value: unknown) => void;
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolveRead = resolve; }) as never);
    const { result } = renderHook(() => useCustomerNotifications(vi.fn()));
    await act(async () => {
      result.current.setNotifications([{ id: "n1", type: "message", title: "رسالة", body: "نص", read_at: null, created_at: 1 }]);
      result.current.setUnreadNotificationCount(1);
    });
    let first!: Promise<void>;
    let second!: Promise<void>;
    await act(async () => {
      first = result.current.markNotificationRead("n1");
      second = result.current.markNotificationRead("n1");
      resolveRead({});
      await Promise.all([first, second]);
    });
    expect(api).toHaveBeenCalledTimes(1);
    expect(result.current.unreadNotificationCount).toBe(0);
  });

  it("does not restore a notification after sign-out while its read request is pending", async () => {
    let resolveRead!: (value: unknown) => void;
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolveRead = resolve; }) as never);
    const { result } = renderHook(() => useCustomerNotifications(vi.fn()));
    await act(async () => {
      result.current.setNotifications([{ id: "n1", type: "message", title: "رسالة", body: "نص", read_at: null, created_at: 1 }]);
      result.current.setUnreadNotificationCount(1);
    });
    let pending!: Promise<void>;
    await act(async () => {
      pending = result.current.markNotificationRead("n1");
      result.current.clearNotifications();
      resolveRead({});
      await pending;
    });
    expect(result.current.notifications).toEqual([]);
    expect(result.current.unreadNotificationCount).toBe(0);
  });

  it("clears state and ignores a stale load response", async () => {
    const resolveLoads: Array<(value: unknown) => void> = [];
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolveLoads.push(resolve); }) as never);
    const { result } = renderHook(() => useCustomerNotifications(vi.fn()));
    let pending!: Promise<void>;
    await act(async () => {
      pending = result.current.loadNotifications();
      result.current.clearNotifications();
    });
    await act(async () => {
      resolveLoads[0]({ notifications: [{ id: "late" }] });
      resolveLoads[1]({ count: 1 });
      await pending;
    });
    expect(result.current.notifications).toEqual([]);
    expect(result.current.unreadNotificationCount).toBe(0);
  });

  it("ignores a notification load that finishes after unmount", async () => {
    const resolveLoads: Array<(value: unknown) => void> = [];
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolveLoads.push(resolve); }) as never);
    const onError = vi.fn();
    const { result, unmount } = renderHook(() => useCustomerNotifications(onError));
    let pending!: Promise<void>;
    await act(async () => { pending = result.current.loadNotifications(); });
    unmount();
    await act(async () => {
      resolveLoads[0]({ notifications: [] });
      resolveLoads[1]({ count: 0 });
      await pending;
    });
    expect(onError).not.toHaveBeenCalled();
  });

  it("does not report a notification read error after unmount", async () => {
    let rejectRead!: (error: Error) => void;
    vi.mocked(api).mockImplementation(() => new Promise((_resolve, reject) => { rejectRead = reject; }) as never);
    const onError = vi.fn();
    const { result, unmount } = renderHook(() => useCustomerNotifications(onError));
    let pending!: Promise<void>;
    await act(async () => { pending = result.current.markNotificationRead("n1"); });
    unmount();
    await act(async () => { rejectRead(new Error("late failure")); await pending; });
    expect(onError).not.toHaveBeenCalled();
  });

  it("does not expose stale-session errors to the UI", async () => {
    vi.mocked(api).mockRejectedValue(new Error("expired"));
    vi.mocked(isStaleSessionRequest).mockReturnValue(true);
    const onError = vi.fn();
    const { result } = renderHook(() => useCustomerNotifications(onError));
    await act(async () => result.current.loadNotifications());
    expect(onError).not.toHaveBeenCalled();
  });
  it("allows a fresh notification read after sign-out while the previous read is pending", async () => {
    const resolvers: Array<() => void> = [];
    vi.mocked(api).mockImplementation(() => new Promise(resolve => {
      resolvers.push(() => resolve({}));
    }) as never);
    const { result } = renderHook(() => useCustomerNotifications(vi.fn()));
    await act(async () => {
      result.current.setNotifications([{ id: "same-id", type: "message", title: "رسالة", body: "نص", read_at: null, created_at: 1 }]);
    });
    let oldRead!: Promise<void>;
    act(() => { oldRead = result.current.markNotificationRead("same-id"); });
    act(() => { result.current.clearNotifications(); });
    let newRead!: Promise<void>;
    act(() => { newRead = result.current.markNotificationRead("same-id"); });
    expect(api).toHaveBeenCalledTimes(2);
    await act(async () => { resolvers[0](); await oldRead; });
    await act(async () => { resolvers[1](); await newRead; });
  });

  it("does not surface a read failure after notification state is cleared", async () => {
    let rejectRead!: (error: Error) => void;
    vi.mocked(api).mockImplementation(() => new Promise((_resolve, reject) => { rejectRead = reject; }) as never);
    const onError = vi.fn();
    const { result } = renderHook(() => useCustomerNotifications(onError));
    let pending!: Promise<void>;
    act(() => { pending = result.current.markNotificationRead("n1"); });
    act(() => { result.current.clearNotifications(); });
    await act(async () => { rejectRead(new Error("late failure")); await pending; });
    expect(onError).not.toHaveBeenCalled();
  });

});
