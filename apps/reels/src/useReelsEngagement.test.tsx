import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, runAction } from "@amal/ui";
import { useReelsEngagement } from "./useReelsEngagement";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
  runAction: vi.fn(),
}));

afterEach(() => vi.clearAllMocks());

const session = {
  accessToken: "access-token",
  tokenType: "Bearer" as const,
  expiresIn: 900,
  user: { id: "user-1", phone: null, displayName: "Test", roles: ["customer"] },
};

function setup() {
  return renderHook(() => useReelsEngagement(
    session, false, { current: 0 }, vi.fn(), vi.fn(), vi.fn(),
  ));
}

describe("Reels engagement lifecycle", () => {
  it("does not start engagement requests after unmount", async () => {
    const { result, unmount } = setup();
    unmount();

    await act(async () => {
      await result.current.loadFollowing();
      await result.current.like("reel-1");
      await result.current.toggleFollow("artisan", "artisan-1");
    });

    expect(api).not.toHaveBeenCalled();
    expect(runAction).not.toHaveBeenCalled();
  });

  it("disables engagement mutation UI updates after unmount", async () => {
    const { result, unmount } = setup();
    await act(async () => { await result.current.like("reel-1"); });
    unmount();

    const options = vi.mocked(runAction).mock.calls[0]?.[1];
    expect(options?.shouldUpdate?.()).toBe(false);
  });
  it("prevents duplicate like requests while the first action is pending", async () => {
    let finish!: () => void;
    vi.mocked(runAction).mockImplementationOnce((() => new Promise<void>(resolve => { finish = resolve; })) as typeof runAction);
    const { result, unmount } = setup();

    act(() => {
      void result.current.like("reel-1");
      void result.current.like("reel-1");
    });

    expect(runAction).toHaveBeenCalledOnce();
    unmount();
    finish();
  });

  it("guards follow mutations against updates after unmount", async () => {
    const { result, unmount } = setup();
    await act(async () => { await result.current.toggleFollow("artisan", "artisan-1"); });
    const options = vi.mocked(runAction).mock.calls[0]?.[1];
    unmount();

    expect(options?.shouldUpdate?.()).toBe(false);
  });

  it("allows a new session generation to like while the previous request is pending", async () => {
    const actionRef = { current: 0 };
    const nextSession = { ...session, accessToken: "new-access-token", user: { ...session.user, id: "user-2" } };
    const resolvers: Array<() => void> = [];
    vi.mocked(runAction).mockImplementation((() => new Promise<void>(resolve => { resolvers.push(resolve); })) as typeof runAction);
    const { result, rerender } = renderHook(({ currentSession }) => useReelsEngagement(
      currentSession, false, actionRef, vi.fn(), vi.fn(), vi.fn(),
    ), { initialProps: { currentSession: session } });
    act(() => { void result.current.like("reel-1"); });
    actionRef.current += 1;
    rerender({ currentSession: nextSession });
    act(() => { void result.current.like("reel-1"); });
    expect(runAction).toHaveBeenCalledTimes(2);
    await act(async () => { resolvers[0](); resolvers[1](); await Promise.resolve(); });
  });

});
