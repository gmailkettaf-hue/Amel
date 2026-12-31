import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { restoreSession, type AmalSession } from "@amal/ui";
import { useReelsDashboard } from "./useReelsDashboard";

const mocks = vi.hoisted(() => ({
  restoreSession: vi.fn(),
  loadFeed: vi.fn(),
  loadFollowing: vi.fn(),
  feedRequestRef: { current: 0 },
  paginationCursorRef: { current: "cursor" as string | null },
  followingRequestRef: { current: 0 },
  commentsRequestRef: { current: 0 },
  libraryRequestRef: { current: 0 },
}));

vi.mock("@amal/ui", () => ({
  restoreSession: mocks.restoreSession,
  isStaleSessionRequest: vi.fn(() => false),
}));

vi.mock("./useReelsFeed", () => ({
  useReelsFeed: () => ({
    loadFeed: mocks.loadFeed,
    feedRequestRef: mocks.feedRequestRef,
    paginationCursorRef: mocks.paginationCursorRef,
    feed: [],
    setFeed: vi.fn(),
  }),
}));
vi.mock("./useReelsEngagement", () => ({
  useReelsEngagement: () => ({
    loadFollowing: mocks.loadFollowing,
    followingRequestRef: mocks.followingRequestRef,
  }),
}));
vi.mock("./useReelsComments", () => ({
  useReelsComments: () => ({ commentsRequestRef: mocks.commentsRequestRef }),
}));
vi.mock("./useReelsLibrary", () => ({
  useReelsLibrary: () => ({ libraryRequestRef: mocks.libraryRequestRef }),
}));

afterEach(() => {
  vi.clearAllMocks();
  mocks.feedRequestRef.current = 0;
  mocks.paginationCursorRef.current = "cursor";
  mocks.followingRequestRef.current = 0;
  mocks.commentsRequestRef.current = 0;
  mocks.libraryRequestRef.current = 0;
});

const artisanSession: AmalSession = {
  accessToken: "access",
  tokenType: "Bearer",
  expiresIn: 900,
  user: { id: "artisan-1", phone: null, displayName: "Artisan", roles: ["artisan"] },
};

describe("useReelsDashboard lifecycle", () => {
  it("loads the public feed and restores the session before loading following", async () => {
    vi.mocked(restoreSession).mockResolvedValue(artisanSession);
    const { result } = renderHook(() => useReelsDashboard());
    expect(result.current.sessionLoading).toBe(true);
    await waitFor(() => expect(result.current.session).toEqual(artisanSession));
    expect(result.current.sessionLoading).toBe(false);
    expect(mocks.loadFeed).toHaveBeenCalledOnce();
    expect(mocks.loadFollowing).toHaveBeenCalledOnce();
    expect(result.current.canPublish).toBe(true);
  });

  it("invalidates all child requests and pagination on unmount", () => {
    vi.mocked(restoreSession).mockResolvedValue(null);
    const { unmount } = renderHook(() => useReelsDashboard());
    expect(mocks.loadFeed).toHaveBeenCalledOnce();
    unmount();
    expect(mocks.feedRequestRef.current).toBe(1);
    expect(mocks.paginationCursorRef.current).toBeNull();
    expect(mocks.followingRequestRef.current).toBe(1);
    expect(mocks.commentsRequestRef.current).toBe(1);
    expect(mocks.libraryRequestRef.current).toBe(1);
  });

  it("does not apply a restored session after unmount", async () => {
    let resolveRestore!: (session: AmalSession | null) => void;
    vi.mocked(restoreSession).mockImplementation(() =>
      new Promise(resolve => { resolveRestore = resolve; }),
    );
    const { result, unmount } = renderHook(() => useReelsDashboard());
    unmount();
    await act(async () => { resolveRestore(artisanSession); await Promise.resolve(); });
    expect(mocks.loadFollowing).not.toHaveBeenCalled();
    expect(result.current.session).toBeNull();
  });
});
