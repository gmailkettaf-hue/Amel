import { beforeEach, describe, expect, it, vi } from "vitest";
import { logout } from "@amal/ui";
import { createCustomerSignOut } from "./customerSignOut";

vi.mock("@amal/ui", () => ({
  logout: vi.fn(),
}));

function createActions(isMounted: () => boolean) {
  return {
    requestsLoadRef: { current: 0 },
    isMounted,
    setRequestsLoading: vi.fn(),
    profile: { invalidateRequests: vi.fn(), reset: vi.fn() },
    conversations: { invalidateConversationRequests: vi.fn(), clearConversationState: vi.fn() },
    searchState: {
      invalidateSearch: vi.fn(),
      setItems: vi.fn(),
      setQuery: vi.fn(),
      setCommune: vi.fn(),
      setSearchCategoryId: vi.fn(),
      setDirectoryCategoryId: vi.fn(),
      setHasSearched: vi.fn(),
    },
    serviceActions: { resetQuotes: vi.fn() },
    favorites: { clearFavorites: vi.fn() },
    notifications: { clearNotifications: vi.fn() },
    setReviewRatings: vi.fn(),
    setReviewComments: vi.fn(),
    setSession: vi.fn(),
    setBusy: vi.fn(),
    setError: vi.fn(),
    setRequests: vi.fn(),
    setServices: vi.fn(),
    setReviews: vi.fn(),
    setNotice: vi.fn(),
    setView: vi.fn(),
  } as unknown as Parameters<typeof createCustomerSignOut>[0];
}

describe("customer sign-out lifecycle", () => {
  beforeEach(() => vi.mocked(logout).mockReset());

  it("does not start sign-out after the dashboard has unmounted", async () => {
    const actions = createActions(() => false);
    const signOut = createCustomerSignOut(actions);

    await signOut();

    expect(logout).not.toHaveBeenCalled();
    expect(actions.requestsLoadRef.current).toBe(0);
    expect(actions.setSession).not.toHaveBeenCalled();
  });

  it("does not update dashboard state when logout finishes after unmount", async () => {
    vi.mocked(logout).mockResolvedValue(undefined);
    const isMounted = vi.fn().mockReturnValueOnce(true).mockReturnValueOnce(false);
    const actions = createActions(isMounted);
    const signOut = createCustomerSignOut(actions);

    await signOut();

    expect(logout).toHaveBeenCalledOnce();
    expect(actions.requestsLoadRef.current).toBe(1);
    expect(actions.setSession).not.toHaveBeenCalled();
    expect(actions.setNotice).not.toHaveBeenCalled();
  });
  it("invalidates private notification and favorite work before awaiting logout", async () => {
    const actions = createActions(() => true);
    vi.mocked(logout).mockImplementation(async () => {
      expect(actions.favorites.clearFavorites).toHaveBeenCalledOnce();
      expect(actions.notifications.clearNotifications).toHaveBeenCalledOnce();
    });
    await createCustomerSignOut(actions)();
    expect(logout).toHaveBeenCalledOnce();
  });

});
