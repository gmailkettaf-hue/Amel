import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, runAction } from "@amal/ui";
import { useAdminModeration } from "./useAdminModeration";

vi.mock("@amal/ui", () => ({ api: vi.fn(), runAction: vi.fn() }));

beforeEach(() => {
  vi.mocked(api).mockReset();
  vi.mocked(runAction).mockReset();
});

describe("useAdminModeration", () => {
  it("filters cases and calculates status counters", async () => {
    const { result } = renderHook(() => useAdminModeration({
      setBusy: vi.fn(), setError: vi.fn(), setNotice: vi.fn(), reload: vi.fn(),
    }));
    await act(async () => result.current.setCases([
      { id: "1", target_type: "reel", target_id: "r1", reporter_id: "u1", reason: "spam", status: "pending", created_at: 1, updated_at: 1 },
      { id: "2", target_type: "artisan", target_id: "a1", reporter_id: "u2", reason: "abuse", status: "reviewing", created_at: 2, updated_at: 2 },
      { id: "3", target_type: "reel", target_id: "r2", reporter_id: "u3", reason: "other", status: "resolved", created_at: 3, updated_at: 3 },
    ]));
    expect(result.current.pendingCount).toBe(1);
    expect(result.current.reviewingCount).toBe(1);
    expect(result.current.resolvedCount).toBe(1);
    expect(result.current.visible.map(item => item.id)).toEqual(["1", "2"]);
    await act(async () => result.current.setQuery("abuse"));
    expect(result.current.visible.map(item => item.id)).toEqual(["2"]);
  });

  it("clears filters and cases when moderation state is reset", async () => {
    const { result } = renderHook(() => useAdminModeration({
      setBusy: vi.fn(), setError: vi.fn(), setNotice: vi.fn(), reload: vi.fn(),
    }));
    await act(async () => {
      result.current.setFilter("resolved");
      result.current.setQuery("term");
      result.current.clearModerationState();
    });
    expect(result.current.cases).toEqual([]);
    expect(result.current.filter).toBe("open");
    expect(result.current.query).toBe("");
  });

  it("does not keep a moderation mutation active after unmount", async () => {
    vi.mocked(runAction).mockImplementation(async () => undefined);
    const { result, unmount } = renderHook(() => useAdminModeration({
      setBusy: vi.fn(), setError: vi.fn(), setNotice: vi.fn(), reload: vi.fn(),
    }));
    await act(async () => result.current.decide("case-1", "resolved"));
    unmount();
    const options = vi.mocked(runAction).mock.calls[0]?.[1];
    expect(options?.shouldUpdate?.()).toBe(false);
  });

  it("submits a decision and reloads after success", async () => {
    const reload = vi.fn().mockResolvedValue(undefined);
    const setNotice = vi.fn();
    vi.mocked(runAction).mockImplementation(async (_action, options) => {
      await options.onSuccess?.({});
    });
    const { result } = renderHook(() => useAdminModeration({
      setBusy: vi.fn(), setError: vi.fn(), setNotice, reload,
    }));
    await act(async () => result.current.decide("case-1", "resolved"));
    expect(runAction).toHaveBeenCalledWith(expect.any(Function), expect.objectContaining({
      fallbackError: "تعذر تحديث البلاغ",
    }));
    expect(setNotice).toHaveBeenCalledWith("تم تحديث حالة البلاغ وتسجيل الإجراء.");
    expect(reload).toHaveBeenCalled();
  });
});
