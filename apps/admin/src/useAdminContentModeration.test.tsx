import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, isStaleSessionRequest } from "@amal/ui";
import { useAdminContentModeration } from "./useAdminContentModeration";
const managed = [{ id: "reel-2", publisher_type: "artisan", publisher_id: "a-2", caption: "منشور", distribution_state: "active" as const, distribution_ends_at: null, created_at: 1700000000000, published_at: 1700000000000 }];

vi.mock("@amal/ui", async importOriginal => {
  const actual = await importOriginal<typeof import("@amal/ui")>();
  return { ...actual, api: vi.fn(), isStaleSessionRequest: vi.fn(actual.isStaleSessionRequest) };
});

const pending = [{ id: "reel-1", publisher_type: "artisan", publisher_id: "a-1", caption: "مقطع", media_asset_id: "asset-1", created_at: 1700000000000 }];
const reports = [{ id: "report-1", reel_id: "reel-1", reporter_id: "u-1", reason: "مخالفة", status: "pending", created_at: 1700000000000 }];
const comments = [{ id: "comment-1", artisan_id: "a-1", customer_id: "u-1", body: "تعليق", status: "visible", created_at: 1700000000000 }];
const audit = [{ id: "audit-1", reel_id: "reel-1", action: "published", actor_id: "admin-1", created_at: 1700000000000 }];

function setup() {
  const setBusy = vi.fn();
  const setError = vi.fn();
  const setNotice = vi.fn();
  const reload = vi.fn().mockResolvedValue(undefined);
  const hook = renderHook(() => useAdminContentModeration({ setBusy, setError, setNotice, reload }));
  return { ...hook, setBusy, setError, setNotice, reload };
}

beforeEach(() => {
  vi.mocked(api).mockReset();
  vi.mocked(isStaleSessionRequest).mockReturnValue(false);
});

describe("useAdminContentModeration", () => {
  it("loads the four content moderation queues", async () => {
    const state = setup();
    vi.mocked(api).mockImplementation(async path => {
      const p = String(path);
      if (p.endsWith("/pending")) return { items: pending } as never;
      if (p.endsWith("/manage")) return { items: managed } as never;
      if (p.endsWith("/reports")) return { items: reports } as never;
      if (p.endsWith("/comments")) return { items: comments } as never;
      return { items: audit } as never;
    });
    const current = true;
    await act(async () => expect(await state.result.current.loadContentModeration(() => current, vi.fn())).toBe(true));
    expect(state.result.current.pendingReels).toEqual(pending);
    expect(state.result.current.managedReels).toEqual(managed);
    expect(state.result.current.reelReports).toEqual(reports);
    expect(state.result.current.portfolioComments).toEqual(comments);
    expect(state.result.current.publicationAudit).toEqual(audit);
  });

  it("stops when the dashboard load becomes obsolete", async () => {
    const state = setup();
    vi.mocked(api).mockResolvedValue({ items: pending } as never);
    await act(async () => expect(await state.result.current.loadContentModeration(() => false, vi.fn())).toBe(false));
    expect(api).not.toHaveBeenCalled();
    expect(state.result.current.pendingReels).toEqual([]);
  });

  it("reports partial queue errors and continues loading remaining queues", async () => {
    const state = setup();
    const partialError = vi.fn();
    vi.mocked(api).mockRejectedValue(new Error("unavailable"));
    await act(async () => expect(await state.result.current.loadContentModeration(() => true, partialError)).toBe(true));
    expect(partialError).toHaveBeenCalledTimes(5);
    expect(partialError).toHaveBeenNthCalledWith(1, "مراجعة Reels");
    expect(partialError).toHaveBeenNthCalledWith(2, "إدارة توزيع Reels");
    expect(partialError).toHaveBeenNthCalledWith(3, "بلاغات Reels");
    expect(partialError).toHaveBeenNthCalledWith(4, "تعليقات معرض الحرفيين");
    expect(partialError).toHaveBeenNthCalledWith(5, "سجل نشر Reels");
  });

  it("aborts queue loading for a stale session", async () => {
    const state = setup();
    const partialError = vi.fn();
    vi.mocked(api).mockRejectedValue(new Error("expired"));
    vi.mocked(isStaleSessionRequest).mockReturnValue(true);
    await act(async () => expect(await state.result.current.loadContentModeration(() => true, partialError)).toBe(false));
    expect(api).toHaveBeenCalledTimes(1);
    expect(partialError).not.toHaveBeenCalled();
  });

  it("reviews a Reel and handles failure branches", async () => {
    const state = setup();
    vi.mocked(api).mockResolvedValue({} as never);
    await act(async () => state.result.current.reviewReel("reel-1", "approve"));
    expect(api).toHaveBeenCalledWith("/api/v1/admin/reels/reel-1/review", { method: "PATCH", body: JSON.stringify({ decision: "approve" }) });
    expect(state.setNotice).toHaveBeenCalledWith("تم اعتماد المقطع ونشره.");
    vi.mocked(api).mockRejectedValue("offline");
    await act(async () => state.result.current.reviewReel("reel-1", "reject"));
    expect(state.setError).toHaveBeenLastCalledWith("تعذر مراجعة المقطع");
    expect(state.reload).toHaveBeenCalledTimes(1);
  });

  it("updates the distribution state and lifetime of a published Reel", async () => {
    const state = setup();
    vi.mocked(api).mockResolvedValue({} as never);
    const endsAt = 1800000000000;
    await act(async () => state.result.current.updateReelDistribution("reel-2", "active", endsAt));
    expect(api).toHaveBeenCalledWith("/api/v1/admin/reels/reel-2/distribution", {
      method: "PATCH",
      body: JSON.stringify({ state: "active", endsAt }),
    });
    expect(state.setNotice).toHaveBeenCalledWith("تم تفعيل توزيع المقطع.");
  });

  it("updates the admin priority used to rank the Reels feed", async () => {
    const state = setup();
    vi.mocked(api).mockResolvedValue({} as never);
    await act(async () => state.result.current.updateReelPriority("reel-2", 50));
    expect(api).toHaveBeenCalledWith("/api/v1/admin/reels/reel-2/priority", {
      method: "PATCH",
      body: JSON.stringify({ priority: 50 }),
    });
    expect(state.setNotice).toHaveBeenCalledWith("تم تحديث أولوية المقطع في الخلاصة.");
  });

  it("reviews Reel reports and handles server errors", async () => {
    const state = setup();
    vi.mocked(api).mockResolvedValue({} as never);
    await act(async () => state.result.current.reviewReelReport("report-1", "resolved"));
    expect(api).toHaveBeenCalledWith("/api/v1/admin/reels/reports/report-1/review", { method: "PATCH", body: JSON.stringify({ status: "resolved" }) });
    expect(state.setNotice).toHaveBeenCalledWith("تم تحديث بلاغ Reels وتسجيل الإجراء.");
    vi.mocked(api).mockRejectedValue(new Error("report failed"));
    await act(async () => state.result.current.reviewReelReport("report-1", "dismissed"));
    expect(state.setError).toHaveBeenLastCalledWith("report failed");
  });

  it("hides, restores and deletes portfolio comments", async () => {
    const state = setup();
    vi.mocked(api).mockResolvedValue({} as never);
    await act(async () => state.result.current.reviewPortfolioComment("comment-1", "hide"));
    expect(state.setNotice).toHaveBeenLastCalledWith("تم إخفاء التعليق.");
    await act(async () => state.result.current.reviewPortfolioComment("comment-1", "restore"));
    expect(state.setNotice).toHaveBeenLastCalledWith("تمت استعادة التعليق.");
    await act(async () => state.result.current.reviewPortfolioComment("comment-1", "delete"));
    expect(api).toHaveBeenLastCalledWith("/api/v1/admin/artisan-portfolio/comments/comment-1", { method: "PATCH", body: JSON.stringify({ action: "delete" }) });
    expect(state.setNotice).toHaveBeenLastCalledWith("تم حذف التعليق المخالف.");
    expect(state.reload).toHaveBeenCalledTimes(3);
  });

  it("clears every content moderation queue", async () => {
    const state = setup();
    vi.mocked(api).mockImplementation(async path => {
      const p = String(path);
      if (p.endsWith("/pending")) return { items: pending } as never;
      if (p.endsWith("/reports")) return { items: reports } as never;
      if (p.endsWith("/comments")) return { items: comments } as never;
      return { items: audit } as never;
    });
    await act(async () => state.result.current.loadContentModeration(() => true, vi.fn()));
    await act(async () => state.result.current.clearContentModerationState());
    expect(state.result.current.pendingReels).toEqual([]);
    expect(state.result.current.managedReels).toEqual([]);
    expect(state.result.current.reelReports).toEqual([]);
    expect(state.result.current.portfolioComments).toEqual([]);
    expect(state.result.current.publicationAudit).toEqual([]);
  });
  it("does not start reel review after unmount", async () => {
    const state = setup();
    state.unmount();
    await act(async () => state.result.current.reviewReel("reel-1", "approve"));
    expect(api).not.toHaveBeenCalled();
  });

  it("does not publish a moderation result after the admin state is cleared", async () => {
    let resolveReview!: (value: unknown) => void;
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolveReview = resolve; }) as never);
    const state = setup();
    let pending!: Promise<void>;
    act(() => { pending = state.result.current.reviewReel("reel-1", "approve"); });
    act(() => { state.result.current.clearContentModerationState(); });
    await act(async () => { resolveReview({}); await pending; });
    expect(state.setNotice).not.toHaveBeenCalled();
    expect(state.reload).not.toHaveBeenCalled();
    expect(state.setBusy).not.toHaveBeenCalledWith(false);
  });

});
