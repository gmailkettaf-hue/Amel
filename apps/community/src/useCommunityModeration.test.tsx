import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { communityRequest, type Report } from "./communityApi";
import { useCommunityModeration } from "./useCommunityModeration";

vi.mock("@amal/ui", () => ({ isStaleSessionRequest: vi.fn(() => false) }));
vi.mock("./communityApi", () => ({ communityRequest: vi.fn() }));
afterEach(() => vi.clearAllMocks());

const session = {
  accessToken: "access-token",
  tokenType: "Bearer" as const,
  expiresIn: 900,
  user: { id: "admin-1", phone: null, displayName: "Admin", roles: ["admin"] },
};

describe("community moderation lifecycle", () => {
  it("does not start moderation requests after unmount", async () => {
    const { result, unmount } = renderHook(() => useCommunityModeration({
      session, setError: vi.fn(), setPosts: vi.fn(),
    }));
    unmount();

    await act(async () => {
      await result.current.loadReports();
      await result.current.moderateReport("report-1", "resolved", "post-1");
    });

    expect(communityRequest).not.toHaveBeenCalled();
  });

  it("does not start report resolution after the post action finishes post-unmount", async () => {
    let resolvePostAction!: () => void;
    vi.mocked(communityRequest).mockImplementation(((path: string) => {
      if (path.includes("/posts/")) return new Promise<never>(resolve => { resolvePostAction = () => resolve({} as never); });
      return Promise.resolve({});
    }) as typeof communityRequest);
    const { result, unmount } = renderHook(() => useCommunityModeration({
      session, setError: vi.fn(), setPosts: vi.fn(),
    }));
    let pending!: Promise<void>;
    act(() => { pending = result.current.moderateReport("report-1", "resolved", "post-1"); });
    unmount();

    await act(async () => { resolvePostAction(); await pending; });

    expect(communityRequest).toHaveBeenCalledTimes(1);
  });
  it("prevents duplicate moderation requests for the same report", async () => {
    let resolvePost!: () => void;
    vi.mocked(communityRequest).mockImplementation(((path: string) => {
      if (path.includes("/posts/")) return new Promise<never>(resolve => { resolvePost = () => resolve({} as never); });
      return Promise.resolve({});
    }) as typeof communityRequest);
    const { result, unmount } = renderHook(() => useCommunityModeration({
      session, setError: vi.fn(), setPosts: vi.fn(),
    }));
    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => {
      first = result.current.moderateReport("report-1", "resolved", "post-1");
      second = result.current.moderateReport("report-1", "resolved", "post-1");
    });
    expect(communityRequest).toHaveBeenCalledTimes(1);
    unmount();
    await act(async () => { resolvePost(); await Promise.all([first, second]); });
    expect(communityRequest).toHaveBeenCalledTimes(1);
  });

  it("does not let a pending report action from an old session block the new session", async () => {
    const resolvers: Array<() => void> = [];
    vi.mocked(communityRequest).mockImplementation((() =>
      new Promise<never>(resolve => { resolvers.push(() => resolve({} as never)); })) as typeof communityRequest);
    const nextSession = { ...session, accessToken: "new-access-token", user: { ...session.user, id: "admin-2" } };
    const { result, rerender } = renderHook(({ currentSession }) => useCommunityModeration({
      session: currentSession, setError: vi.fn(), setPosts: vi.fn(),
    }), { initialProps: { currentSession: session } });
    let oldAction!: Promise<void>;
    act(() => { oldAction = result.current.moderateReport("report-1", "dismissed"); });
    rerender({ currentSession: nextSession });
    let newAction!: Promise<void>;
    act(() => { newAction = result.current.moderateReport("report-1", "dismissed"); });
    expect(communityRequest).toHaveBeenCalledTimes(2);
    await act(async () => { resolvers[0](); await oldAction; });
    await act(async () => { resolvers[1](); await newAction; });
  });

  it("does not let an older report list restore a report after moderation", async () => {
    let resolveList!: (value: { items: Report[] }) => void;
    vi.mocked(communityRequest)
      .mockImplementationOnce((() => new Promise<{ items: Report[] }>(resolve => { resolveList = resolve; })) as typeof communityRequest)
      .mockResolvedValueOnce(undefined);
    const { result } = renderHook(() => useCommunityModeration({
      session, setError: vi.fn(), setPosts: vi.fn(),
    }));
    let load!: Promise<void>;
    act(() => { load = result.current.loadReports(); });
    await act(async () => { await result.current.moderateReport("report-1", "dismissed"); });
    await act(async () => {
      resolveList({ items: [{ id: "report-1", post_id: "post-1", reason: "spam", post_body: "body", author_name: "user", created_at: 1 }] });
      await load;
    });
    expect(result.current.reports).toEqual([]);
  });

  it("does not report an old session's moderation failure after session replacement", async () => {
    let rejectAction!: (error: Error) => void;
    vi.mocked(communityRequest).mockImplementation(() =>
      new Promise((_, reject) => { rejectAction = reject; }) as never,
    );
    const setError = vi.fn();
    const { result, rerender } = renderHook(({ currentSession }) => useCommunityModeration({
      session: currentSession, setError, setPosts: vi.fn(),
    }), { initialProps: { currentSession: session as typeof session | null } });
    let pending!: Promise<void>;
    act(() => { pending = result.current.moderateReport("report-1", "dismissed"); });
    rerender({ currentSession: null });
    rerender({ currentSession: session });
    await act(async () => { rejectAction(new Error("old session failure")); await pending; });
    expect(setError).not.toHaveBeenCalled();
  });

});
