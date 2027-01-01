import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, uploadApiWithProgress } from "@amal/ui";
import { useReelsLibrary } from "./useReelsLibrary";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  uploadApiWithProgress: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
}));

afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); });

const session = {
  accessToken: "access-token",
  tokenType: "Bearer" as const,
  expiresIn: 900,
  user: { id: "artisan-1", phone: null, displayName: "Test", roles: ["artisan"] },
};

function setup(sessionActionRef = { current: 0 }) {
  return renderHook(() => useReelsLibrary(session, false, sessionActionRef, vi.fn(), vi.fn()));
}

describe("Reels library lifecycle", () => {
  it("deletes an owned Reel and removes it from the visible library", async () => {
    vi.mocked(api)
      .mockResolvedValueOnce({
        items: [{
          id: "reel-1",
          caption: "عمل تجريبي",
          publication_state: "draft",
          distribution_state: "active",
          created_at: 1,
          is_free: 1,
        }],
      } as never)
      .mockResolvedValueOnce({} as never);
    const { result } = setup();

    await act(async () => { await result.current.loadLibrary(); });
    expect(result.current.library).toHaveLength(1);

    await act(async () => { await result.current.deleteReel("reel-1"); });

    expect(api).toHaveBeenLastCalledWith("/api/v1/reels/reel-1", { method: "DELETE" });
    expect(result.current.library).toHaveLength(0);
    expect(result.current.uploadStatus).toContain("تم حذف المقطع");
  });

  it("checks quota before transferring any video bytes", async () => {
    vi.mocked(api).mockResolvedValue({ allowed: false, reason: "account_reel_limit" } as never);
    const { result } = setup();
    act(() => { result.current.setSelectedVideo(new File(["video"], "clip.mp4", { type: "video/mp4" })); });
    await act(async () => {
      await result.current.uploadVideo({ preventDefault: vi.fn() } as never);
    });
    expect(api).toHaveBeenCalledWith("/api/v1/reels/uploads/quota?sizeBytes=5");
    expect(uploadApiWithProgress).not.toHaveBeenCalled();
  });

  it("does not start library requests after unmount", async () => {
    const { result, unmount } = setup();
    unmount();

    await act(async () => { await result.current.loadLibrary(); });

    expect(api).not.toHaveBeenCalled();
  });

  it("cleans up an upload asset created after the screen unmounts", async () => {
    let resolveUpload!: (value: { mediaAssetId: string; status: string }) => void;
    vi.mocked(uploadApiWithProgress).mockImplementation(() => new Promise(resolve => { resolveUpload = resolve; }) as never);
    vi.mocked(api).mockImplementation((path) => path.startsWith("/api/v1/reels/uploads/quota")
      ? Promise.resolve({ allowed: true }) as never
      : Promise.resolve({}) as never);
    const { result, unmount } = setup();
    act(() => { result.current.setSelectedVideo(new File(["video"], "clip.mp4", { type: "video/mp4" })); });
    let pending!: Promise<void>;
    act(() => { pending = result.current.uploadVideo({ preventDefault: vi.fn() } as never); });
    await waitFor(() => expect(uploadApiWithProgress).toHaveBeenCalledOnce());
    unmount();

    await act(async () => {
      resolveUpload({ mediaAssetId: "asset-1", status: "ready" });
      await pending;
    });

    expect(api).toHaveBeenCalledWith("/api/v1/reels/uploads/asset-1", { method: "DELETE" });
  });
  it("prevents duplicate upload requests while an upload is pending", async () => {
    let resolveUpload!: (value: { mediaAssetId: string; status: string }) => void;
    vi.mocked(uploadApiWithProgress).mockImplementation(() => new Promise(resolve => { resolveUpload = resolve; }) as never);
    vi.mocked(api).mockImplementation(path => path.startsWith("/api/v1/reels/uploads/quota")
      ? Promise.resolve({ allowed: true }) as never
      : Promise.resolve({}) as never);
    const { result, unmount } = setup();
    act(() => { result.current.setSelectedVideo(new File(["video"], "clip.mp4", { type: "video/mp4" })); });
    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => {
      first = result.current.uploadVideo({ preventDefault: vi.fn() } as never);
      second = result.current.uploadVideo({ preventDefault: vi.fn() } as never);
    });

    await waitFor(() => expect(uploadApiWithProgress).toHaveBeenCalledOnce());
    unmount();
    await act(async () => {
      resolveUpload({ mediaAssetId: "asset-duplicate", status: "ready" });
      await Promise.all([first, second]);
    });
  });

  it("allows a new session generation to upload while an older upload is pending", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "canPlayType").mockReturnValue("");
    const actionRef = { current: 0 };
    const nextSession = { ...session, accessToken: "new-access-token", user: { ...session.user, id: "artisan-2" } };
    const uploadResolvers: Array<(value: { mediaAssetId: string; status: string }) => void> = [];
    vi.mocked(uploadApiWithProgress).mockImplementation(() => new Promise(resolve => { uploadResolvers.push(resolve); }) as never);
    vi.mocked(api).mockImplementation((path) => path.startsWith("/api/v1/reels/uploads/quota")
      ? Promise.resolve({ allowed: true }) as never
      : path === "/api/v1/reels/me/library"
        ? Promise.resolve({ items: [] }) as never
        : Promise.resolve({ id: "reel-1", state: "draft" }) as never);
    const { result, rerender } = renderHook(({ currentSession }) => useReelsLibrary(
      currentSession, false, actionRef, vi.fn(), vi.fn(),
    ), { initialProps: { currentSession: session } });
    act(() => { result.current.setSelectedVideo(new File(["video"], "clip.mp4", { type: "video/mp4" })); });
    let oldUpload!: Promise<void>;
    act(() => { oldUpload = result.current.uploadVideo({ preventDefault: vi.fn() } as never); });
    await waitFor(() => expect(uploadResolvers).toHaveLength(1));
    actionRef.current += 1;
    rerender({ currentSession: nextSession });
    let newUpload!: Promise<void>;
    act(() => { newUpload = result.current.uploadVideo({ preventDefault: vi.fn() } as never); });
    await waitFor(() => expect(uploadResolvers).toHaveLength(2));
    await act(async () => {
      uploadResolvers[0]({ mediaAssetId: "asset-old", status: "ready" });
      uploadResolvers[1]({ mediaAssetId: "asset-new", status: "ready" });
      await Promise.all([oldUpload, newUpload]);
    });
    expect(api).toHaveBeenCalledWith("/api/v1/reels/uploads/asset-old", { method: "DELETE" });
    expect(api).toHaveBeenCalledWith("/api/v1/reels/drafts", expect.any(Object));
  });

});
