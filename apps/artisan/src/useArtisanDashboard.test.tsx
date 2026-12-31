import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, logout, restoreSession } from "@amal/ui";
import { useArtisanDashboard } from "./useArtisanDashboard";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  logout: vi.fn(),
  restoreSession: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
}));

vi.mock("./useArtisanMessaging", () => ({
  useArtisanMessaging: () => ({
    conversations: [], messages: [], activeConversation: "", messageBody: "",
    setConversations: vi.fn(), setMessages: vi.fn(), setActiveConversation: vi.fn(),
    setMessageBody: vi.fn(), messageDraftVersionRef: { current: 0 },
    reset: vi.fn(), openConversation: vi.fn(), sendMessage: vi.fn(),
  }),
}));

vi.mock("./useArtisanNotifications", () => ({
  useArtisanNotifications: () => ({
    notifications: [], unreadNotificationCount: 0,
    setNotifications: vi.fn(), setUnreadNotificationCount: vi.fn(),
    markNotificationRead: vi.fn(), reset: vi.fn(),
  }),
}));

vi.mock("./useArtisanMutations", () => ({
  useArtisanMutations: () => ({
    submitForReview: vi.fn(), save: vi.fn(), toggleAvailability: vi.fn(),
    add: vi.fn(), remove: vi.fn(), updateService: vi.fn(),
    updatePortfolioItem: vi.fn(), deletePortfolioItem: vi.fn(), submitQuote: vi.fn(),
  }),
}));

beforeEach(() => {
  vi.mocked(api).mockReset();
  vi.mocked(logout).mockReset();
  vi.mocked(restoreSession).mockResolvedValue(null);
});

afterEach(() => vi.restoreAllMocks());

describe("artisan dashboard lifecycle", () => {
  it("does not start dashboard loading after unmount", async () => {
    const { result, unmount } = renderHook(() => useArtisanDashboard());
    const load = result.current.load;
    unmount();

    await act(async () => { await load(); });

    expect(api).not.toHaveBeenCalled();
  });

  it("does not start sign-out after unmount", async () => {
    const { result, unmount } = renderHook(() => useArtisanDashboard());
    const signOut = result.current.signOut;
    unmount();

    await act(async () => { await signOut(); });

    expect(logout).not.toHaveBeenCalled();
  });
});
