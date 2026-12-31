import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { api, restoreSession } from "@amal/ui";
import { useArtisanPublicProfile } from "./useArtisanPublicProfile";

vi.mock("@amal/ui", async () => ({
  ...(await vi.importActual<typeof import("@amal/ui")>("@amal/ui")),
  api: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
  restoreSession: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("useArtisanPublicProfile optional loading", () => {
  it("keeps the public profile available and reports optional endpoint failures safely", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.mocked(restoreSession).mockResolvedValue(null);
    vi.mocked(api).mockImplementation(async path => {
      const url = String(path);
      if (url.endsWith("/profile")) {
        return {
          artisan: {
            user_id: "artisan-1",
            display_name: "حرفي سطيف",
            bio: null,
            commune: "العلمة",
            years_experience: 5,
            is_available: 1,
            is_showcase: 0,
          },
          offerings: [],
        } as never;
      }
      if (url.endsWith("/portfolio")) throw new TypeError("private portfolio endpoint detail");
      if (url.endsWith("/count")) throw new Error("private follower endpoint detail");
      return {} as never;
    });

    const { result } = renderHook(() => useArtisanPublicProfile("artisan-1"));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.artisan?.user_id).toBe("artisan-1");
    expect(result.current.portfolio).toEqual([]);
    expect(result.current.followersCount).toBe(0);
    expect(warning).toHaveBeenCalledWith("AMAL artisan profile portfolio loading failed:", "TypeError");
    expect(warning).toHaveBeenCalledWith("AMAL artisan profile follower count loading failed:", "Error");
    expect(warning).not.toHaveBeenCalledWith(expect.anything(), expect.stringContaining("private"));
  });

  it("ignores a session restoration failure after the profile unmounts", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    let rejectSession!: (cause: unknown) => void;
    vi.mocked(restoreSession).mockReturnValue(new Promise((_, reject) => { rejectSession = reject; }));
    const { unmount } = renderHook(() => useArtisanPublicProfile("artisan-3"));
    unmount();
    rejectSession(new TypeError("late refresh failure"));
    await Promise.resolve();
    await Promise.resolve();
    expect(api).not.toHaveBeenCalled();
    expect(warning).not.toHaveBeenCalled();
  });

  it("shows session restoration failure while still loading public artisan data", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.mocked(restoreSession).mockRejectedValue(new TypeError("private refresh details"));
    vi.mocked(api).mockImplementation(async path => {
      if (String(path).endsWith("/profile")) {
        return {
          artisan: {
            user_id: "artisan-2",
            display_name: "حرفي",
            bio: null,
            commune: "سطيف",
            years_experience: 1,
            is_available: 1,
            is_showcase: 0,
          },
          offerings: [],
        } as never;
      }
      if (String(path).endsWith("/portfolio")) return { items: [] } as never;
      if (String(path).endsWith("/count")) return { count: 0 } as never;
      return {} as never;
    });

    const { result } = renderHook(() => useArtisanPublicProfile("artisan-2"));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.artisan?.user_id).toBe("artisan-2");
    expect(result.current.error).toContain("private refresh details");
    expect(warning).toHaveBeenCalledWith("AMAL artisan profile session restoration failed:", "TypeError");
    expect(warning).not.toHaveBeenCalledWith(expect.anything(), expect.stringContaining("private refresh details"));
  });
  it("does not let an older artisan profile overwrite a newly selected artisan", async () => {
    vi.mocked(restoreSession).mockResolvedValue(null);
    let resolveOld!: (value: unknown) => void;
    vi.mocked(api).mockImplementation(async path => {
      const url = String(path);
      if (url.endsWith("/profile") && url.includes("artisan-old")) {
        return new Promise(resolve => { resolveOld = resolve; }) as never;
      }
      if (url.endsWith("/profile")) {
        return { artisan: { user_id: "artisan-new", display_name: "الجديد", bio: null, commune: "سطيف", years_experience: 1, is_available: 1, is_showcase: 0 }, offerings: [] } as never;
      }
      if (url.endsWith("/portfolio")) return { items: [] } as never;
      if (url.endsWith("/count")) return { count: 2 } as never;
      return {} as never;
    });
    const { result, rerender } = renderHook(({ id }) => useArtisanPublicProfile(id), { initialProps: { id: "artisan-old" } });
    await waitFor(() => expect(api).toHaveBeenCalled());
    rerender({ id: "artisan-new" });
    await waitFor(() => expect(result.current.artisan?.user_id).toBe("artisan-new"));
    resolveOld({ artisan: { user_id: "artisan-old", display_name: "القديم", bio: null, commune: "العلمة", years_experience: 1, is_available: 1, is_showcase: 0 }, offerings: [] });
    await Promise.resolve();
    expect(result.current.artisan?.user_id).toBe("artisan-new");
  });

});
