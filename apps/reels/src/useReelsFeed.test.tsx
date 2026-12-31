import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { api, type AmalSession } from "@amal/ui";
import { useReelsFeed } from "./useReelsFeed";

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

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("useReelsFeed view tracking", () => {
  it("increments the view count once after a successful view request", async () => {
    vi.mocked(api).mockResolvedValue({ recorded: true });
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
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("logs only the error class and allows retry after a failed view request", async () => {
    const failure = new TypeError("private network detail");
    vi.mocked(api).mockRejectedValueOnce(failure).mockResolvedValueOnce({ recorded: true });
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
    expect(api).toHaveBeenCalledTimes(2);
  });
});


describe("useReelsFeed unmount lifecycle", () => {
  it("does not start view tracking after unmount", () => {
    const { result, unmount } = renderHook(() => useReelsFeed(session, vi.fn()));
    unmount();

    act(() => result.current.recordReelView("reel-after-unmount"));

    expect(api).not.toHaveBeenCalled();
  });

  it("isolates view deduplication and late responses across account sessions", async () => {
    const pending: Array<(value: { recorded: boolean }) => void> = [];
    vi.mocked(api).mockImplementation((() => new Promise<{ recorded: boolean }>(resolve => { pending.push(resolve); })) as typeof api);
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
    act(() => result.current.recordReelView("reel-session"));
    expect(api).toHaveBeenCalledTimes(2);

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
    vi.mocked(api).mockImplementation((() => new Promise<{ recorded: boolean }>(resolve => { resolveView = resolve; })) as typeof api);
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { result, unmount } = renderHook(() => useReelsFeed(session, vi.fn()));

    act(() => result.current.recordReelView("reel-pending"));
    expect(api).toHaveBeenCalledTimes(1);
    unmount();
    resolveView({ recorded: true });
    await Promise.resolve();

    expect(warning).not.toHaveBeenCalled();
  });
});
