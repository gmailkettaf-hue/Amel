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
});
