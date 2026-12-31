import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { restoreSession, runAction } from "@amal/ui";
import { communityRequest } from "./communityApi";
import { useCommunityDashboard } from "./useCommunityDashboard";

vi.mock("@amal/ui", () => ({
  isStaleSessionRequest: vi.fn(() => false),
  restoreSession: vi.fn(),
  runAction: vi.fn(),
}));

vi.mock("./communityApi", () => ({
  CORE_URL: "https://amal-core.pages.dev",
  communityRequest: vi.fn(),
}));

vi.mock("./useCommunityComments", () => ({
  useCommunityComments: () => ({
    activeComments: null, comments: [], replyTo: null,
    showComments: vi.fn(), closeComments: vi.fn(), addComment: vi.fn(),
  }),
}));
vi.mock("./useCommunityModeration", () => ({
  useCommunityModeration: () => ({ reports: [], loadReports: vi.fn() }),
}));
vi.mock("./useCommunityNotifications", () => ({
  useCommunityNotifications: () => ({ notifications: [], unread: 0, loadNotifications: vi.fn() }),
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

describe("community dashboard lifecycle", () => {
  it("does not start a feed request after the hook has unmounted", async () => {
    vi.mocked(restoreSession).mockReturnValue(new Promise(() => undefined));
    const { result, unmount } = renderHook(() => useCommunityDashboard());
    const load = result.current.load;
    unmount();

    await act(async () => { await load(session); });

    expect(communityRequest).not.toHaveBeenCalled();
  });

  it("does not run mutation UI callbacks after unmount", async () => {
    vi.mocked(restoreSession).mockResolvedValue(session);
    vi.mocked(communityRequest).mockResolvedValue({ items: [], nextCursor: null });
    const { result, unmount } = renderHook(() => useCommunityDashboard());
    await waitFor(() => expect(result.current.session).toEqual(session));
    act(() => result.current.setBody("منشور تجريبي"));
    const publish = result.current.publish;
    unmount();

    await act(async () => {
      await publish({ preventDefault: vi.fn() } as unknown as React.FormEvent);
    });

    const options = vi.mocked(runAction).mock.calls[0]?.[1];
    expect(options?.shouldUpdate?.()).toBe(false);
  });

  it("invalidates an in-flight feed request when the hook unmounts", async () => {
    let resolveFeed!: (value: { items: []; nextCursor: null }) => void;
    vi.mocked(restoreSession).mockResolvedValue(session);
    vi.mocked(communityRequest).mockImplementation((() =>
      new Promise(resolve => { resolveFeed = resolve; })) as typeof communityRequest);
    const { unmount } = renderHook(() => useCommunityDashboard());
    await waitFor(() => expect(communityRequest).toHaveBeenCalledTimes(1));
    unmount();

    resolveFeed({ items: [], nextCursor: null });
    await Promise.resolve();

    expect(communityRequest).toHaveBeenCalledTimes(1);
  });
});
