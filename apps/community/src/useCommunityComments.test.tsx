import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useCommunityComments } from "./useCommunityComments";
import { communityRequest } from "./communityApi";

vi.mock("@amal/ui", () => ({
  isStaleSessionRequest: vi.fn(() => false),
}));

vi.mock("./communityApi", () => ({
  communityRequest: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const session = {
  accessToken: "access-token",
  tokenType: "Bearer" as const,
  expiresIn: 900,
  user: { id: "user-1", phone: null, displayName: "Test", roles: ["customer"] },
};

const comment = (id: string) => ({
  id,
  reply_to_id: null,
  author_id: "user-1",
  author_name: "Test",
  body: id,
  created_at: 1,
});

describe("community comments", () => {
  it("ignores a late response after the user switches to another post", async () => {
    let resolveFirst!: (value: { items: ReturnType<typeof comment>[] }) => void;

    vi.mocked(communityRequest).mockImplementation(((path: string) => {
      if (path.includes("/post-1/comments")) {
        return new Promise<{ items: ReturnType<typeof comment>[] }>(resolve => { resolveFirst = resolve; });
      }
      return Promise.resolve({ items: [comment("post-2-comment")] });
    }) as typeof communityRequest);

    const { result } = renderHook(() => useCommunityComments({
      session,
      reloadFeed: async () => undefined,
      refreshNotifications: async () => undefined,
      setError: vi.fn(),
    }));

    act(() => { void result.current.showComments("post-1"); });
    await act(async () => { await result.current.showComments("post-2"); });
    expect(result.current.activeComments).toBe("post-2");
    expect(result.current.comments.map(item => item.id)).toEqual(["post-2-comment"]);

    await act(async () => {
      resolveFirst({ items: [comment("late-post-1-comment")] });
      await Promise.resolve();
    });

    expect(result.current.comments.map(item => item.id)).toEqual(["post-2-comment"]);
  });

  it("does not refresh dashboard data when a comment finishes after unmount", async () => {
    let resolvePost!: () => void;
    vi.mocked(communityRequest).mockImplementation(((path: string, _token: string, init?: RequestInit) => {
      if (init?.method === "POST") return new Promise<never>(resolve => { resolvePost = () => resolve({} as never); });
      return Promise.resolve({ items: [] });
    }) as typeof communityRequest);
    const reloadFeed = vi.fn().mockResolvedValue(undefined);
    const refreshNotifications = vi.fn().mockResolvedValue(undefined);
    const setError = vi.fn();
    const { result, unmount } = renderHook(() => useCommunityComments({
      session, reloadFeed, refreshNotifications, setError,
    }));
    await act(async () => { await result.current.showComments("post-1"); });
    act(() => { result.current.setCommentBody("تعليق"); });
    let pending!: Promise<void>;
    act(() => { pending = result.current.addComment({ preventDefault: vi.fn() } as never); });
    unmount();
    await act(async () => { resolvePost(); await pending; });
    expect(reloadFeed).not.toHaveBeenCalled();
    expect(refreshNotifications).not.toHaveBeenCalled();
    expect(setError).not.toHaveBeenCalled();
  });

  it("clears comments and invalidates an in-flight request when the panel closes", async () => {
    let resolveRequest!: (value: { items: ReturnType<typeof comment>[] }) => void;
    vi.mocked(communityRequest).mockImplementation((() =>
      new Promise<{ items: ReturnType<typeof comment>[] }>(resolve => { resolveRequest = resolve; })) as typeof communityRequest);

    const { result } = renderHook(() => useCommunityComments({
      session,
      reloadFeed: async () => undefined,
      refreshNotifications: async () => undefined,
      setError: vi.fn(),
    }));

    act(() => { void result.current.showComments("post-1"); });
    await act(async () => { await result.current.showComments("post-1"); });
    resolveRequest({ items: [comment("late-comment")] });
    await act(async () => { await Promise.resolve(); });

    expect(result.current.activeComments).toBeNull();
    expect(result.current.comments).toEqual([]);
  });
  it("sends only one comment mutation while the first submit is pending", async () => {
    let resolveComment!: () => void;
    vi.mocked(communityRequest).mockImplementation(((path: string, _token: string, init?: RequestInit) => {
      if (init?.method === "POST") return new Promise<never>(resolve => { resolveComment = () => resolve({} as never); });
      return Promise.resolve({ items: [] });
    }) as typeof communityRequest);
    const { result, unmount } = renderHook(() => useCommunityComments({
      session, reloadFeed: vi.fn().mockResolvedValue(undefined),
      refreshNotifications: vi.fn().mockResolvedValue(undefined), setError: vi.fn(),
    }));
    await act(async () => { await result.current.showComments("post-1"); });
    act(() => { result.current.setCommentBody("تعليق"); });
    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => {
      first = result.current.addComment({ preventDefault: vi.fn() } as never);
      second = result.current.addComment({ preventDefault: vi.fn() } as never);
    });
    expect(communityRequest).toHaveBeenCalledTimes(2);
    unmount();
    await act(async () => { resolveComment(); await Promise.all([first, second]); });
  });

  it("ignores comments loaded under a previous account session", async () => {
    let resolveComments!: (value: { items: ReturnType<typeof comment>[] }) => void;
    vi.mocked(communityRequest).mockImplementation((() =>
      new Promise<{ items: ReturnType<typeof comment>[] }>(resolve => { resolveComments = resolve; })) as typeof communityRequest);
    const nextSession = { ...session, accessToken: "new-access-token", user: { ...session.user, id: "user-2" } };
    const { result, rerender } = renderHook(({ currentSession }) => useCommunityComments({
      session: currentSession, reloadFeed: async () => undefined,
      refreshNotifications: async () => undefined, setError: vi.fn(),
    }), { initialProps: { currentSession: session } });
    act(() => { void result.current.showComments("post-1"); });
    rerender({ currentSession: nextSession });
    await act(async () => { resolveComments({ items: [comment("old-account-comment")] }); await Promise.resolve(); });
    expect(result.current.comments).toEqual([]);
    expect(result.current.activeComments).toBeNull();
  });

  it("does not let a pending comment from a previous session block the new session", async () => {
    const resolvers: Array<() => void> = [];
    vi.mocked(communityRequest).mockImplementation(((path: string, _token: string, init?: RequestInit) => {
      if (init?.method === "POST") return new Promise<never>(resolve => { resolvers.push(() => resolve({} as never)); });
      return Promise.resolve({ items: [] });
    }) as typeof communityRequest);
    const nextSession = { ...session, accessToken: "new-access-token", user: { ...session.user, id: "user-2" } };
    const { result, rerender } = renderHook(({ currentSession }) => useCommunityComments({
      session: currentSession, reloadFeed: async () => undefined,
      refreshNotifications: async () => undefined, setError: vi.fn(),
    }), { initialProps: { currentSession: session } });
    await act(async () => { await result.current.showComments("post-1"); });
    act(() => { result.current.setCommentBody("old account"); });
    let oldSend!: Promise<void>;
    act(() => { oldSend = result.current.addComment({ preventDefault: vi.fn() } as never); });
    rerender({ currentSession: nextSession });
    await act(async () => { await result.current.showComments("post-1"); });
    act(() => { result.current.setCommentBody("new account"); });
    let newSend!: Promise<void>;
    act(() => { newSend = result.current.addComment({ preventDefault: vi.fn() } as never); });
    expect(communityRequest).toHaveBeenCalledTimes(4);
    await act(async () => { resolvers[0](); await oldSend; });
    await act(async () => { resolvers[1](); await newSend; });
  });

});
