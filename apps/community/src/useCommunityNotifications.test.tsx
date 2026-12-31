import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useState } from "react";
import { communityRequest } from "./communityApi";
import { useCommunityNotifications } from "./useCommunityNotifications";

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

describe("community notifications", () => {
  it("does not decrement unread count when marking an already-read notice", async () => {
    vi.mocked(communityRequest).mockResolvedValueOnce({
      items: [
        { id: "read", type: "comment", post_id: "p1", comment_id: null, message: "Read", created_at: 1, read_at: 2 },
        { id: "unread", type: "comment", post_id: "p1", comment_id: null, message: "Unread", created_at: 2, read_at: null },
      ],
      unread: 1,
    });

    const { result } = renderHook(() => {
      const [error, setError] = useState("");
      return { ...useCommunityNotifications({ session, setError }), error };
    });

    await act(async () => result.current.loadNotifications());
    expect(result.current.unread).toBe(1);

    await act(async () => result.current.markNotice({
      id: "read",
      type: "comment",
      post_id: "p1",
      comment_id: null,
      message: "Read",
      created_at: 1,
      read_at: 2,
    }));

    expect(result.current.unread).toBe(1);
    expect(communityRequest).toHaveBeenCalledTimes(1);
  });

  it("does not start notification requests after unmount", async () => {
    const { result, unmount } = renderHook(() => {
      const [, setError] = useState("");
      return useCommunityNotifications({ session, setError });
    });
    unmount();
    await act(async () => {
      await result.current.loadNotifications();
      await result.current.markNotice({ id: "n1", type: "comment", post_id: "p1", comment_id: null, message: "n", created_at: 1, read_at: null });
      await result.current.readAll();
    });
    expect(communityRequest).not.toHaveBeenCalled();
  });

  it("decrements unread count after marking an unread notice", async () => {
    vi.mocked(communityRequest)
      .mockResolvedValueOnce({
        items: [
          { id: "unread", type: "comment", post_id: "p1", comment_id: null, message: "Unread", created_at: 2, read_at: null },
        ],
        unread: 1,
      })
      .mockResolvedValueOnce(undefined);

    const { result } = renderHook(() => {
      const [error, setError] = useState("");
      return { ...useCommunityNotifications({ session, setError }), error };
    });

    await act(async () => result.current.loadNotifications());
    await act(async () => result.current.markNotice({
      id: "unread",
      type: "comment",
      post_id: "p1",
      comment_id: null,
      message: "Unread",
      created_at: 2,
      read_at: null,
    }));

    expect(result.current.unread).toBe(0);
  });
  it("does not let a pending single-read response override read-all", async () => {
    let resolveSingle!: () => void;
    vi.mocked(communityRequest)
      .mockResolvedValueOnce({ items: [{ id: "n1", type: "comment", post_id: "p1", comment_id: null, message: "Unread", created_at: 1, read_at: null }], unread: 1 })
      .mockImplementationOnce((() => new Promise<never>(resolve => { resolveSingle = () => resolve({} as never); })) as typeof communityRequest)
      .mockResolvedValueOnce(undefined);
    const { result } = renderHook(() => {
      const [, setError] = useState("");
      return useCommunityNotifications({ session, setError });
    });
    await act(async () => result.current.loadNotifications());
    const notice = { id: "n1", type: "comment" as const, post_id: "p1", comment_id: null, message: "Unread", created_at: 1, read_at: null };
    let single!: Promise<void>;
    act(() => { single = result.current.markNotice(notice); });
    await act(async () => { await result.current.readAll(); });
    resolveSingle();
    await act(async () => { await single; });
    expect(result.current.unread).toBe(0);
    expect(result.current.notifications.every(item => item.read_at !== null)).toBe(true);
  });

  it("sends only one read-all mutation while the first request is pending", async () => {
    let resolveReadAll!: () => void;
    vi.mocked(communityRequest).mockImplementation((() =>
      new Promise<never>(resolve => { resolveReadAll = () => resolve({} as never); })) as typeof communityRequest);
    const { result, unmount } = renderHook(() => {
      const [, setError] = useState("");
      return useCommunityNotifications({ session, setError });
    });
    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => {
      first = result.current.readAll();
      second = result.current.readAll();
    });
    expect(communityRequest).toHaveBeenCalledTimes(1);
    unmount();
    await act(async () => { resolveReadAll(); await Promise.all([first, second]); });
  });

  it("allows a new account to read an identically keyed notice while the old request is pending", async () => {
    const resolvers: Array<() => void> = [];
    vi.mocked(communityRequest).mockImplementation((() =>
      new Promise<never>(resolve => { resolvers.push(() => resolve({} as never)); })) as typeof communityRequest);
    const nextSession = { ...session, accessToken: "new-access-token", user: { ...session.user, id: "user-2" } };
    const notice = { id: "same-id", type: "comment" as const, post_id: "p1", comment_id: null, message: "Unread", created_at: 1, read_at: null };
    const { result, rerender } = renderHook(({ currentSession }) => {
      const [, setError] = useState("");
      return useCommunityNotifications({ session: currentSession, setError });
    }, { initialProps: { currentSession: session } });
    let oldRead!: Promise<void>;
    act(() => { oldRead = result.current.markNotice(notice); });
    rerender({ currentSession: nextSession });
    let newRead!: Promise<void>;
    act(() => { newRead = result.current.markNotice(notice); });
    expect(communityRequest).toHaveBeenCalledTimes(2);
    await act(async () => { resolvers[0](); await oldRead; });
    await act(async () => { resolvers[1](); await newRead; });
  });

  it("does not surface a notification failure from a previous session generation", async () => {
    let rejectRead!: (error: Error) => void;
    vi.mocked(communityRequest).mockImplementation(() =>
      new Promise((_, reject) => { rejectRead = reject; }) as never,
    );
    const setError = vi.fn();
    const { result, rerender } = renderHook(({ currentSession }) => {
      return useCommunityNotifications({ session: currentSession, setError });
    }, { initialProps: { currentSession: session as typeof session | null } });
    const notice = { id: "notice-1", type: "comment", post_id: "post-1", comment_id: null, message: "Unread", created_at: 1, read_at: null };
    let pending!: Promise<void>;
    act(() => { pending = result.current.markNotice(notice); });
    rerender({ currentSession: null });
    rerender({ currentSession: session });
    await act(async () => { rejectRead(new Error("old session failure")); await pending; });
    expect(setError).not.toHaveBeenCalled();
  });

  it("keeps same-token notice locks isolated across logout and login", async () => {
    const resolvers: Array<() => void> = [];
    vi.mocked(communityRequest).mockImplementation(() =>
      new Promise<never>(resolve => { resolvers.push(() => resolve({} as never)); }),
    );
    const { result, rerender } = renderHook(({ currentSession }) => {
      const [, setError] = useState("");
      return useCommunityNotifications({ session: currentSession, setError });
    }, { initialProps: { currentSession: session as typeof session | null } });
    const notice = { id: "same-notice", type: "comment", post_id: "p1", comment_id: null, message: "Unread", created_at: 1, read_at: null };
    let oldRead!: Promise<void>;
    act(() => { oldRead = result.current.markNotice(notice); });
    rerender({ currentSession: null });
    rerender({ currentSession: session });
    let currentRead!: Promise<void>;
    act(() => { currentRead = result.current.markNotice(notice); });
    await act(async () => { resolvers[0](); await oldRead; });
    let duplicate!: Promise<void>;
    act(() => { duplicate = result.current.markNotice(notice); });
    expect(communityRequest).toHaveBeenCalledTimes(2);
    await act(async () => { resolvers[1](); await Promise.all([currentRead, duplicate]); });
  });

});
