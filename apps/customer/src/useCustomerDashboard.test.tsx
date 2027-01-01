import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, logout, restoreSession } from "@amal/ui";
import { useCustomerDashboard } from "./useCustomerDashboard";

vi.mock("@amal/ui", async () => ({
  ...(await vi.importActual<typeof import("@amal/ui")>("@amal/ui")),
  api: vi.fn(),
  logout: vi.fn(),
  restoreSession: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
}));

beforeEach(() => {
  vi.mocked(api).mockReset();
  vi.mocked(logout).mockReset();
  vi.mocked(restoreSession).mockResolvedValue(null);
  vi.mocked(api).mockResolvedValue({ categories: [{ id: "cat-1", nameAr: "كهرباء", nameFr: "Electric" }] } as never);
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
});

afterEach(() => vi.restoreAllMocks());

describe("useCustomerDashboard", () => {
  it("loads public categories without a session and exposes customer role state", async () => {
    const { result } = renderHook(() => useCustomerDashboard());
    await waitFor(() => expect(result.current.categories).toEqual([
      { id: "cat-1", nameAr: "كهرباء", nameFr: "Electric" },
    ]));
    expect(result.current.session).toBeNull();
    expect(result.current.isCustomer).toBe(false);
    expect(api).toHaveBeenCalledWith("/api/v1/catalog/categories");
  });

  it("opens the public artisan directory when requested by Core", async () => {
    window.history.replaceState({}, "", "/customer/?view=explore");
    const { result } = renderHook(() => useCustomerDashboard());
    expect(result.current.view).toBe("explore");
    expect(result.current.session).toBeNull();
  });

  it("changes dashboard view and scrolls to the top", async () => {
    const { result } = renderHook(() => useCustomerDashboard());
    await act(async () => result.current.go("explore"));
    expect(result.current.view).toBe("explore");
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
  });

  it("signs out and clears customer-owned state", async () => {
    const { result } = renderHook(() => useCustomerDashboard());
    await act(async () => {
      result.current.setCategories([{ id: "cat-2", nameAr: "نجارة", nameFr: "Bois" }]);
      result.current.setRequests([{ id: "r1", title: "طلب", description: "وصف", commune: "العلمة", status: "open", created_at: 1 }]);
      result.current.setServices([{ id: "s1", request_id: "r1", status: "active", created_at: 1, updated_at: 1 }]);
      result.current.setReviews([{ id: "rev1", service_id: "s1", rating: 5, comment: null, created_at: 1 }]);
      result.current.setReviewRatings({ s1: "5" });
      result.current.setReviewComments({ s1: "خاص" });
      result.current.setItems([{ user_id: "artisan-1", display_name: "حرفي" } as never]);
      result.current.setQuery("نجار");
      result.current.setCommune("العلمة");
      result.current.setSearchCategoryId("cat-1");
      result.current.setDirectoryCategoryId("cat-2");
      result.current.setHasSearched(true);
    });
    await act(async () => {
      result.current.setBusy(true);
      await result.current.signOut();
    });
    expect(logout).toHaveBeenCalledOnce();
    expect(result.current.busy).toBe(false);
    expect(result.current.error).toBe("");
    expect(result.current.session).toBeNull();
    expect(result.current.requests).toEqual([]);
    expect(result.current.services).toEqual([]);
    expect(result.current.reviews).toEqual([]);
    expect(result.current.reviewRatings).toEqual({});
    expect(result.current.reviewComments).toEqual({});
    expect(result.current.items).toEqual([]);
    expect(result.current.query).toBe("");
    expect(result.current.commune).toBe("");
    expect(result.current.searchCategoryId).toBe("");
    expect(result.current.directoryCategoryId).toBe("");
    expect(result.current.hasSearched).toBe(false);
    expect(result.current.notice).toBe("تم تسجيل الخروج.");
    expect(result.current.view).toBe("home");
  });
  it("does not start request loading after the dashboard unmounts", async () => {
    let resolveSession!: (value: null) => void;
    vi.mocked(restoreSession).mockReturnValue(new Promise<null>(resolve => { resolveSession = resolve; }));
    const { result, unmount } = renderHook(() => useCustomerDashboard());
    const loadRequests = result.current.loadRequests;
    unmount();

    await act(async () => { await loadRequests(); });
    await act(async () => { resolveSession(null); await Promise.resolve(); await Promise.resolve(); });
    expect(api).not.toHaveBeenCalled();
  });

});
