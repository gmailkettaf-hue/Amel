import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, isStaleSessionRequest } from "@amal/ui";
import { useAdminNotifications } from "./useAdminNotifications";
import type { Notification } from "./types";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
}));

const rows = [
  { id: "notice-1", type: "Quotes.Submitted", title: "Quote", body: "New quote", read_at: null, created_at: 10 },
  { id: "notice-2", type: "Services.Created", title: "Service", body: "New service", read_at: null, created_at: 20 },
] satisfies Notification[];

function setup() {
  const setError = vi.fn();
  const hook = renderHook(() => useAdminNotifications({ setError }));
  return { ...hook, setError };
}

beforeEach(() => {
  vi.mocked(api).mockReset();
  vi.mocked(isStaleSessionRequest).mockReturnValue(false);
  vi.restoreAllMocks();
});

describe("useAdminNotifications", () => {
  it("marks only the requested notification as read", async () => {
    const state = setup();
    state.result.current.setNotifications(rows);
    vi.mocked(api).mockResolvedValue({} as never);
    vi.spyOn(Date, "now").mockReturnValue(1234);
    await act(async () => state.result.current.markNotificationRead("notice-1"));
    expect(api).toHaveBeenCalledWith("/api/v1/notifications/notice-1/read", { method: "PATCH" });
    expect(state.result.current.notifications).toEqual([
      { ...rows[0], read_at: 1234 },
      rows[1],
    ]);
    expect(state.setError).not.toHaveBeenCalled();
  });

  it("surfaces ordinary read failures", async () => {
    const state = setup();
    vi.mocked(api).mockRejectedValue(new Error("server unavailable"));
    await act(async () => state.result.current.markNotificationRead("notice-1"));
    expect(state.setError).toHaveBeenCalledWith("server unavailable");
  });

  it("suppresses stale-session failures", async () => {
    const state = setup();
    vi.mocked(api).mockRejectedValue(new Error("session changed"));
    vi.mocked(isStaleSessionRequest).mockReturnValue(true);
    await act(async () => state.result.current.markNotificationRead("notice-1"));
    expect(state.setError).not.toHaveBeenCalled();
  });

  it("does not restore notification state after sign-out while a read is pending", async () => {
    const state = setup();
    state.result.current.setNotifications(rows);
    let resolveRequest!: (value: unknown) => void;
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolveRequest = resolve; }) as never);
    let pending!: Promise<void>;
    await act(async () => {
      pending = state.result.current.markNotificationRead("notice-1");
      state.result.current.clearNotifications();
    });
    await act(async () => {
      resolveRequest({});
      await pending;
    });
    expect(state.result.current.notifications).toEqual([]);
  });

  it("clears the complete notification collection", () => {
    const state = setup();
    state.result.current.setNotifications(rows);
    act(() => state.result.current.clearNotifications());
    expect(state.result.current.notifications).toEqual([]);
  });
});
