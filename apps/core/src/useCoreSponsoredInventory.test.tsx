import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { api } from "@amal/ui";
import { useCoreSponsoredInventory } from "./useCoreSponsoredInventory";

vi.mock("@amal/ui", () => ({ api: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const creative = {
  campaign_id: "campaign-1",
  creative_id: "creative-1",
  title: "خدمة تجريبية",
  destination_url: "https://example.com",
  impressionToken: "impression-token",
  clickToken: "click-token",
};

describe("useCoreSponsoredInventory", () => {
  it("loads inventory and records one impression for the first creative", async () => {
    vi.mocked(api)
      .mockResolvedValueOnce({ items: [creative] } as never)
      .mockResolvedValueOnce({} as never);
    const { result } = renderHook(() => useCoreSponsoredInventory());

    await waitFor(() => expect(result.current.sponsored).toEqual([creative]));
    await waitFor(() => expect(api).toHaveBeenCalledTimes(2));
    expect(api).toHaveBeenNthCalledWith(2, "/api/v1/advertising/events", {
      method: "POST",
      body: JSON.stringify({ trackingToken: creative.impressionToken }),
    });
  });

  it("keeps the screen usable and reports a failed inventory request", async () => {
    const diagnostic = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(api).mockRejectedValueOnce(new Error("network failure"));
    const { result } = renderHook(() => useCoreSponsoredInventory());

    await waitFor(() => expect(diagnostic).toHaveBeenCalledWith(
      "AMAL sponsored inventory request failed:",
      "Error",
    ));
    expect(result.current.sponsored).toEqual([]);
  });

  it("reports impression failures without discarding the loaded creative", async () => {
    const diagnostic = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(api)
      .mockResolvedValueOnce({ items: [creative] } as never)
      .mockRejectedValueOnce(new Error("tracking unavailable"));
    const { result } = renderHook(() => useCoreSponsoredInventory());

    await waitFor(() => expect(result.current.sponsored).toEqual([creative]));
    await waitFor(() => expect(diagnostic).toHaveBeenCalledWith(
      "AMAL sponsored impression tracking failed:",
      "Error",
    ));
  });
});
