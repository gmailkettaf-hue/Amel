import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, StaleSessionRequestError } from "@amal/ui";
import { useAdminAccounts } from "./useAdminAccounts";

vi.mock("@amal/ui", async importOriginal => {
  const actual = await importOriginal<typeof import("@amal/ui")>();
  return { ...actual, api: vi.fn() };
});

beforeEach(() => {
  vi.mocked(api).mockReset();
});

describe("useAdminAccounts", () => {
  it("updates account status and reloads", async () => {
    vi.mocked(api).mockResolvedValue({} as never);
    const reload = vi.fn().mockResolvedValue(undefined);
    const setNotice = vi.fn();
    const { result } = renderHook(() => useAdminAccounts({
      setBusy: vi.fn(), setError: vi.fn(), setNotice, reload,
    }));
    await act(async () => result.current.setUserStatus("user-1", "suspended"));
    expect(api).toHaveBeenCalledWith("/api/v1/admin/users/user-1/status", {
      method: "PATCH", body: JSON.stringify({ status: "suspended" }),
    });
    expect(setNotice).toHaveBeenCalledWith("تم تعليق الحساب.");
    expect(reload).toHaveBeenCalled();
  });

  it("updates roles and replays dead letters", async () => {
    vi.mocked(api).mockResolvedValue({} as never);
    const reload = vi.fn().mockResolvedValue(undefined);
    const setNotice = vi.fn();
    const { result } = renderHook(() => useAdminAccounts({
      setBusy: vi.fn(), setError: vi.fn(), setNotice, reload,
    }));
    await act(async () => result.current.setUserRoles("user-2", ["artisan"]));
    await act(async () => result.current.replayDeadLetter("event-1"));
    expect(api).toHaveBeenNthCalledWith(1, "/api/v1/admin/users/user-2/roles", {
      method: "PATCH", body: JSON.stringify({ roles: ["artisan"] }),
    });
    expect(api).toHaveBeenNthCalledWith(2, "/api/v1/admin/outbox/dead-letters/event-1/replay", { method: "POST" });
    expect(reload).toHaveBeenCalledTimes(2);
    expect(setNotice).toHaveBeenLastCalledWith("أُعيد الحدث إلى قائمة المعالجة.");
  });

  it("clears all account and operations data", async () => {
    const { result } = renderHook(() => useAdminAccounts({
      setBusy: vi.fn(), setError: vi.fn(), setNotice: vi.fn(), reload: vi.fn(),
    }));
    await act(async () => {
      result.current.setUsers([{ id: "u1" } as never]);
      result.current.setDeadLetters([{ id: "d1" } as never]);
      result.current.setOutboxSummary({ counts: [], oldestPendingAt: null, deadLetterCount: 0 });
      result.current.setAuditLog([{ id: "a1" } as never]);
      result.current.setMetrics({} as never);
      result.current.clearAccountState();
    });
    expect(result.current.users).toEqual([]);
    expect(result.current.deadLetters).toEqual([]);
    expect(result.current.outboxSummary).toBeNull();
    expect(result.current.auditLog).toEqual([]);
    expect(result.current.metrics).toBeNull();
  });

  it("surfaces ordinary errors and suppresses stale-session errors", async () => {
    const setError = vi.fn();
    const { result } = renderHook(() => useAdminAccounts({
      setBusy: vi.fn(), setError, setNotice: vi.fn(), reload: vi.fn(),
    }));
    vi.mocked(api).mockRejectedValue(new Error("offline"));
    await act(async () => result.current.setUserStatus("u1", "active"));
    expect(setError).toHaveBeenCalledWith("offline");
    vi.mocked(api).mockRejectedValue(new StaleSessionRequestError());
    setError.mockClear();
    await act(async () => result.current.setUserRoles("u1", ["customer"]));
    expect(setError).not.toHaveBeenCalledWith("offline");
  });
  it("does not start account mutations after unmount", async () => {
    const { result, unmount } = renderHook(() => useAdminAccounts({
      setBusy: vi.fn(), setError: vi.fn(), setNotice: vi.fn(), reload: vi.fn(),
    }));
    unmount();
    await act(async () => result.current.setUserStatus("user-1", "suspended"));
    expect(api).not.toHaveBeenCalled();
  });

  it("does not reload account state when a mutation completes after sign-out", async () => {
    let resolveStatus!: (value: unknown) => void;
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolveStatus = resolve; }) as never);
    const reload = vi.fn().mockResolvedValue(undefined);
    const setNotice = vi.fn();
    const { result } = renderHook(() => useAdminAccounts({
      setBusy: vi.fn(), setError: vi.fn(), setNotice, reload,
    }));
    let pending!: Promise<void>;
    act(() => { pending = result.current.setUserStatus("user-1", "suspended"); });
    act(() => { result.current.clearAccountState(); });
    await act(async () => { resolveStatus({}); await pending; });
    expect(setNotice).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

});
