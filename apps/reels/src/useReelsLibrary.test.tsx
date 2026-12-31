import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "@amal/ui";
import { useReelsLibrary } from "./useReelsLibrary";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
}));

afterEach(() => vi.clearAllMocks());

const session = {
  accessToken: "access-token",
  tokenType: "Bearer" as const,
  expiresIn: 900,
  user: { id: "artisan-1", phone: null, displayName: "Test", roles: ["artisan"] },
};

function setup(sessionActionRef = { current: 0 }) {
  return renderHook(() => useReelsLibrary(session, sessionActionRef, vi.fn(), vi.fn()));
}

describe("Reels library lifecycle", () => {
  it("does not start library requests after unmount", async () => {
    const { result, unmount } = setup();
    unmount();

    await act(async () => { await result.current.loadLibrary(); });

    expect(api).not.toHaveBeenCalled();
  });

  it("cleans up an upload asset created after the screen unmounts", async () => {
    let resolveUpload!: (value: { mediaAssetId: string; status: string }) => void;
    vi.mocked(api).mockImplementation((path) => {
      if (path === "/api/v1/reels/uploads") {
        return new Promise(resolve => { resolveUpload = resolve; }) as never;
      }
      return Promise.resolve({}) as never;
    });
    const { result, unmount } = setup();
    act(() => { result.current.setSelectedVideo(new File(["video"], "clip.mp4", { type: "video/mp4" })); });
    let pending!: Promise<void>;
    act(() => { pending = result.current.uploadVideo({ preventDefault: vi.fn() } as never); });
    unmount();

    await act(async () => {
      resolveUpload({ mediaAssetId: "asset-1", status: "ready" });
      await pending;
    });

    expect(api).toHaveBeenNthCalledWith(2, "/api/v1/reels/uploads/asset-1", { method: "DELETE" });
  });
  it("prevents duplicate upload requests while an upload is pending", async () => {
    let resolveUpload!: (value: { mediaAssetId: string; status: string }) => void;
    vi.mocked(api).mockImplementation((path) => {
      if (path === "/api/v1/reels/uploads") {
        return new Promise(resolve => { resolveUpload = resolve; }) as never;
      }
      return Promise.resolve({}) as never;
    });
    const { result, unmount } = setup();
    act(() => { result.current.setSelectedVideo(new File(["video"], "clip.mp4", { type: "video/mp4" })); });
    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => {
      first = result.current.uploadVideo({ preventDefault: vi.fn() } as never);
      second = result.current.uploadVideo({ preventDefault: vi.fn() } as never);
    });

    expect(api).toHaveBeenCalledOnce();
    unmount();
    await act(async () => {
      resolveUpload({ mediaAssetId: "asset-duplicate", status: "ready" });
      await Promise.all([first, second]);
    });
  });

});
