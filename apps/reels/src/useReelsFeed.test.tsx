import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { api, type AmalSession } from "@amal/ui";
import { useReelsFeed } from "./useReelsFeed";
import type { Reel } from "./types";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
}));

const session: AmalSession = {
  accessToken: "access",
  tokenType: "Bearer",
  expiresIn: 900,
  user: { id: "customer-1", phone: null, displayName: "Customer", roles: ["customer"] },
};

const inventoryPath = "/api/v1/advertising/inventory?surface=reels";
const reelApiCalls = () => vi.mocked(api).mock.calls.filter(([path]) => String(path).startsWith("/api/v1/reels/"));

beforeEach(() => {
  vi.mocked(api).mockImplementation(((path: string) => path === inventoryPath
    ? Promise.resolve({ items: [] })
    : Promise.resolve({ items: [], nextCursor: null })) as typeof api);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("useReelsFeed view tracking", () => {
  it("increments the view count once after a successful view request", async () => {
    vi.mocked(api).mockImplementation(((path: string) => path === inventoryPath ? Promise.resolve({ items: [] }) : Promise.resolve({ recorded: true })) as typeof api);
    const setError = vi.fn();
    const { result } = renderHook(() => useReelsFeed(session, setError));
    act(() => {
      result.current.setFeed([{
        reel_id: "reel-1",
        publisher_id: "artisan-1",
        publisher_type: "artisan",
        media_asset_id: "asset-1",
        caption: null,
        published_at: 1,
        like_count: 0,
        view_count: 4,
        comment_count: 0,
      }]);
      result.current.recordReelView("reel-1");
      result.current.recordReelView("reel-1");
    });
    await waitFor(() => expect(result.current.feed[0].view_count).toBe(5));
    expect(reelApiCalls()).toHaveLength(1);
  });

  it("logs only the error class and allows retry after a failed view request", async () => {
    const failure = new TypeError("private network detail");
    let viewAttempts = 0;
    vi.mocked(api).mockImplementation(((path: string) => {
      if (path === inventoryPath) return Promise.resolve({ items: [] });
      viewAttempts += 1;
      return viewAttempts === 1 ? Promise.reject(failure) : Promise.resolve({ recorded: true });
    }) as typeof api);
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { result } = renderHook(() => useReelsFeed(session, vi.fn()));
    act(() => {
      result.current.setFeed([{
        reel_id: "reel-1",
        publisher_id: "artisan-1",
        publisher_type: "artisan",
        media_asset_id: "asset-1",
        caption: null,
        published_at: 1,
        like_count: 0,
        view_count: 4,
        comment_count: 0,
      }]);
      result.current.recordReelView("reel-1");
    });
    await waitFor(() => expect(warning).toHaveBeenCalledWith("AMAL Reel view tracking failed:", "TypeError"));
    expect(warning).not.toHaveBeenCalledWith(expect.anything(), expect.stringContaining("private network detail"));
    act(() => result.current.recordReelView("reel-1"));
    await waitFor(() => expect(result.current.feed[0].view_count).toBe(5));
    expect(reelApiCalls()).toHaveLength(2);
  });
});


describe("useReelsFeed unmount lifecycle", () => {
  it("does not start view tracking after unmount", () => {
    const { result, unmount } = renderHook(() => useReelsFeed(session, vi.fn()));
    unmount();

    act(() => result.current.recordReelView("reel-after-unmount"));

    expect(reelApiCalls()).toHaveLength(0);
  });

  it("discards an in-flight older pagination page when a fresh feed load starts", async () => {
    const pending: Array<(value: { items: Reel[]; nextCursor: string | null }) => void> = [];
    vi.mocked(api).mockImplementation(((path: string) => path === inventoryPath
      ? Promise.resolve({ items: [] })
      : new Promise(resolve => { pending.push(resolve as (value: { items: Reel[]; nextCursor: string | null }) => void); })) as typeof api);
    const { result } = renderHook(() => useReelsFeed(session, vi.fn()));
    const reel = (id: string) => ({
      reel_id: id,
      publisher_id: "artisan-1",
      publisher_type: "artisan" as const,
      media_asset_id: "asset-1",
      caption: null,
      published_at: id === "fresh" ? 3 : 1,
      like_count: 0,
      view_count: 0,
      comment_count: 0,
    });

    let initial!: Promise<void>;
    act(() => { initial = result.current.loadFeed(); });
    await act(async () => {
      pending[0]!({ items: [reel("initial")], nextCursor: "cursor-old" });
      await initial;
    });

    let olderPage!: Promise<void>;
    act(() => { olderPage = result.current.loadMoreFeed(); });
    expect(result.current.loadingMore).toBe(true);

    let freshLoad!: Promise<void>;
    act(() => { freshLoad = result.current.loadFeed(); });
    expect(result.current.loadingMore).toBe(false);
    expect(result.current.nextCursor).toBeNull();

    await act(async () => {
      pending[2]!({ items: [reel("fresh")], nextCursor: "cursor-fresh" });
      await freshLoad;
    });
    await act(async () => {
      pending[1]!({ items: [reel("stale-page")] as never[], nextCursor: null });
      await olderPage;
    });

    expect(result.current.feed.map(item => item.reel_id)).toEqual(["fresh"]);
    expect(result.current.nextCursor).toBe("cursor-fresh");
  });

  it("clears the previous account feed immediately when the session changes", () => {
    const { result, rerender } = renderHook(
      ({ activeSession }: { activeSession: AmalSession | null }) => useReelsFeed(activeSession, vi.fn()),
      { initialProps: { activeSession: session } },
    );
    act(() => {
      result.current.setFeed([{
        reel_id: "previous-account-reel",
        publisher_id: "artisan-1",
        publisher_type: "artisan",
        media_asset_id: "asset-1",
        caption: null,
        published_at: 1,
        like_count: 0,
        view_count: 0,
        comment_count: 0,
      }]);
      result.current.setFeedLoadFailed(true);
      result.current.setNextCursor("previous-account-cursor");
    });

    rerender({ activeSession: { ...session, accessToken: "new-account-token", user: { ...session.user, id: "customer-2" } } });

    expect(result.current.feed).toEqual([]);
    expect(result.current.feedLoadFailed).toBe(false);
    expect(result.current.nextCursor).toBeNull();
    expect(result.current.loadingMore).toBe(false);
  });

  it("ignores an in-flight feed response after the account session changes", async () => {
    let resolveFeed!: (value: { items: Reel[]; nextCursor: string | null }) => void;
    vi.mocked(api).mockImplementation(<T,>(path: string) => path === inventoryPath
      ? Promise.resolve({ items: [] }) as unknown as Promise<T>
      : new Promise<T>(resolve => { resolveFeed = value => resolve(value as T); }));
    const { result, rerender } = renderHook(
      ({ activeSession }: { activeSession: AmalSession | null }) => useReelsFeed(activeSession, vi.fn()),
      { initialProps: { activeSession: session } },
    );

    let pending!: Promise<void>;
    act(() => { pending = result.current.loadFeed(); });
    expect(result.current.feedLoading).toBe(true);
    rerender({ activeSession: { ...session, accessToken: "new-account-token", user: { ...session.user, id: "customer-2" } } });
    expect(result.current.feedLoading).toBe(false);

    await act(async () => {
      resolveFeed({
        items: [{
          reel_id: "old-account-result",
          publisher_id: "artisan-1",
          publisher_type: "artisan",
          media_asset_id: "asset-1",
          caption: null,
          published_at: 1,
          like_count: 0,
          view_count: 0,
          comment_count: 0,
        }],
        nextCursor: "old-cursor",
      });
      await pending;
    });

    expect(result.current.feed).toEqual([]);
    expect(result.current.nextCursor).toBeNull();
    expect(result.current.feedLoading).toBe(false);
  });

  it("isolates view deduplication and late responses across account sessions", async () => {
    const pending: Array<(value: { recorded: boolean }) => void> = [];
    vi.mocked(api).mockImplementation(((path: string) => path === inventoryPath
      ? Promise.resolve({ items: [] })
      : new Promise<{ recorded: boolean }>(resolve => { pending.push(resolve); })) as typeof api);
    const { result, rerender } = renderHook(
      ({ activeSession }: { activeSession: AmalSession | null }) => useReelsFeed(activeSession, vi.fn()),
      { initialProps: { activeSession: session } },
    );
    act(() => {
      result.current.setFeed([{
        reel_id: "reel-session",
        publisher_id: "artisan-1",
        publisher_type: "artisan",
        media_asset_id: "asset-1",
        caption: null,
        published_at: 1,
        like_count: 0,
        view_count: 4,
        comment_count: 0,
      }]);
      result.current.recordReelView("reel-session");
    });
    rerender({ activeSession: { ...session, accessToken: "next-account-token", user: { ...session.user, id: "customer-2" } } });
    act(() => result.current.setFeed([{
      reel_id: "reel-session", publisher_id: "artisan-1", publisher_type: "artisan",
      media_asset_id: "asset-1", caption: null, published_at: 1,
      like_count: 0, view_count: 4, comment_count: 0,
    }]));
    act(() => result.current.recordReelView("reel-session"));
    expect(reelApiCalls()).toHaveLength(2);

    await act(async () => {
      pending[0]!({ recorded: true });
      await Promise.resolve();
    });
    expect(result.current.feed[0]?.view_count).toBe(4);

    await act(async () => {
      pending[1]!({ recorded: true });
      await Promise.resolve();
    });
    expect(result.current.feed[0]?.view_count).toBe(5);
  });

  it("ignores a view-tracking response that arrives after unmount", async () => {
    let resolveView!: (value: { recorded: boolean }) => void;
    vi.mocked(api).mockImplementation(((path: string) => path === inventoryPath
      ? Promise.resolve({ items: [] })
      : new Promise<{ recorded: boolean }>(resolve => { resolveView = resolve; })) as typeof api);
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { result, unmount } = renderHook(() => useReelsFeed(session, vi.fn()));

    act(() => result.current.recordReelView("reel-pending"));
    expect(reelApiCalls()).toHaveLength(1);
    unmount();
    resolveView({ recorded: true });
    await Promise.resolve();

    expect(warning).not.toHaveBeenCalled();
  });
});
