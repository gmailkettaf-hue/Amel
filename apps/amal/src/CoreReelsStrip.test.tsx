import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import CoreReelsStrip from "./CoreReelsStrip";

const { api, safeMediaUrl } = vi.hoisted(() => ({
  api: vi.fn(),
  safeMediaUrl: (value: string | null | undefined) => value?.startsWith("/") ? value : undefined,
}));

vi.mock("@amal/ui", () => ({ api, safeMediaUrl }));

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
    render(<CoreReelsStrip onOpen={onOpen} />);

    const first = await screen.findByRole("button", { name: "نجارة" });
    expect(screen.getByRole("button", { name: "عرض الكل" })).toBeTruthy();
    expect(api).toHaveBeenCalledWith("/api/v1/reels/feed?limit=8");
    first.click();
    expect(onOpen).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "مشاهدة المقطع 2" })).toBeTruthy();
  });

  it("keeps the Core home clean when the public feed is empty or unavailable", async () => {
    api.mockResolvedValue({ items: [] });
    const empty = render(<CoreReelsStrip onOpen={vi.fn()} />);
    await waitFor(() => expect(empty.container.firstChild).toBeNull());
    empty.unmount();

    api.mockRejectedValueOnce(new Error("offline"));
    const failed = render(<CoreReelsStrip onOpen={vi.fn()} />);
    await waitFor(() => expect(failed.container.firstChild).toBeNull());
  });
});
