import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "@amal/ui";
import { useReelsComments } from "./useReelsComments";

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

describe("Reels comments lifecycle", () => {
  it("does not start comment loading after unmount", async () => {
    const { result, unmount } = renderHook(() => useReelsComments(
      session, { current: 0 }, vi.fn(), vi.fn(), vi.fn(),
    ));
    unmount();

    await act(async () => { await result.current.openComments("reel-1"); });

    expect(api).not.toHaveBeenCalled();
  });

  it("ignores a comment response that arrives after unmount", async () => {
    let resolveComments!: (value: { comments: [] }) => void;
    vi.mocked(api).mockImplementation(() => new Promise(resolve => {
      resolveComments = resolve;
    }) as never);
    const setError = vi.fn();
    const { result, unmount } = renderHook(() => useReelsComments(
      session, { current: 0 }, vi.fn(), setError, vi.fn(),
    ));
    let pending!: Promise<void>;
    act(() => { pending = result.current.openComments("reel-1"); });
    unmount();

    await act(async () => {
      resolveComments({ comments: [] });
      await pending;
    });

    expect(setError).not.toHaveBeenCalled();
  });
});
