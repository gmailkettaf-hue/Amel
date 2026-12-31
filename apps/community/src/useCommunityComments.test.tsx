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
});
