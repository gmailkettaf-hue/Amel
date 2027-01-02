import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CoreReelsStrip from "./CoreReelsStrip";

const { api, safeMediaUrl } = vi.hoisted(() => ({
  api: vi.fn(),
  safeMediaUrl: (value: string | null | undefined) => value?.startsWith("/") ? value : undefined,
}));

vi.mock("@amal/ui", () => ({ API_BASE: "https://api.example.test", api, safeMediaUrl }));

afterEach(() => {
  cleanup();
  api.mockReset();
});

describe("CoreReelsStrip", () => {
  it("shows a compact horizontal preview of public Reels and opens the full feed", async () => {
    api.mockResolvedValue({ items: [
      { reel_id: "r1", caption: "نجارة", publisher_type: "artisan", poster_url: "/media/reel-1.jpg" },
      { reel_id: "r2", caption: null, publisher_type: "community", poster_url: null },
    ] });
    const onOpen = vi.fn();
    const onOpenAll = vi.fn();
    render(<CoreReelsStrip onOpen={onOpen} onOpenAll={onOpenAll} />);

    const first = await screen.findByRole("button", { name: "نجارة" });
    expect(screen.getByRole("button", { name: "عرض الكل" })).toBeTruthy();
    expect(api).toHaveBeenCalledWith("/api/v1/reels/feed?limit=8");
    first.click();
    expect(onOpen).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "مشاهدة المقطع 2" })).toBeTruthy();
    screen.getByRole("button", { name: "عرض الكل" }).click();
    expect(onOpenAll).toHaveBeenCalledOnce();
  });

  it("does not navigate to Reels while the home feed is loading", async () => {
    let finish!: (value: { items: Array<{ reel_id: string; caption: string; publisher_type: string }> }) => void;
    api.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const onOpenAll = vi.fn();
    render(<CoreReelsStrip onOpen={vi.fn()} onOpenAll={onOpenAll} />);

    expect(screen.getByRole("status").textContent).toContain("جارٍ تحميل المقاطع");
    expect(screen.queryByRole("button", { name: "اكتشف Reels" })).toBeNull();
    expect(onOpenAll).not.toHaveBeenCalled();

    finish({ items: [{ reel_id: "r-loaded", caption: "مقطع جاهز", publisher_type: "artisan" }] });
    expect(await screen.findByRole("button", { name: "مقطع جاهز" })).toBeTruthy();
    expect(onOpenAll).not.toHaveBeenCalled();
  });

  it("keeps a visible Reels entry point when the public feed is empty or unavailable", async () => {
    api.mockResolvedValue({ items: [] });
    const onOpen = vi.fn();
    const onOpenAll = vi.fn();
    const empty = render(<CoreReelsStrip onOpen={onOpen} onOpenAll={onOpenAll} />);
    expect(await screen.findByRole("button", { name: "اكتشف Reels" })).toBeTruthy();
    empty.unmount();

    api.mockRejectedValueOnce(new Error("offline"));
    render(<CoreReelsStrip onOpen={onOpen} onOpenAll={onOpenAll} />);
    expect(await screen.findByRole("button", { name: "اكتشف Reels" })).toBeTruthy();
    screen.getByRole("button", { name: "اكتشف Reels" }).click();
    expect(onOpenAll).toHaveBeenCalledOnce();
    expect(onOpen).not.toHaveBeenCalled();
  });
});
