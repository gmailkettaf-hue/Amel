import { renderHook, act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, runAction } from "@amal/ui";
import { useAdvertisingCampaignActions } from "./useAdvertisingCampaignActions";

vi.mock("@amal/ui", () => ({ api: vi.fn(), runAction: vi.fn() }));

afterEach(() => vi.clearAllMocks());

describe("advertising campaign action lifecycle", () => {
  it("does not start a campaign mutation after unmount", async () => {
    const { result, unmount } = renderHook(() => useAdvertisingCampaignActions({
      selectedCampaign: null,
      selectedIdRef: { current: "" },
      setBusy: vi.fn(),
      setUploadProgress: vi.fn(),
      setError: vi.fn(),
      setNotice: vi.fn(),
      loadWorkspace: vi.fn(),
      loadCreatives: vi.fn(),
    }));
    unmount();

    await act(async () => { await result.current.submitCampaign("campaign-1"); });

    expect(runAction).not.toHaveBeenCalled();
    expect(api).not.toHaveBeenCalled();
  });

  it("disables campaign mutation UI updates after unmount", async () => {
    const { result, unmount } = renderHook(() => useAdvertisingCampaignActions({
      selectedCampaign: null,
      selectedIdRef: { current: "" },
      setBusy: vi.fn(),
      setUploadProgress: vi.fn(),
      setError: vi.fn(),
      setNotice: vi.fn(),
      loadWorkspace: vi.fn(),
      loadCreatives: vi.fn(),
    }));
    await act(async () => { await result.current.submitCampaign("campaign-1"); });
    unmount();

    const options = vi.mocked(runAction).mock.calls[0]?.[1];
    expect(options?.shouldUpdate?.()).toBe(false);
  });
  it("invalidates pending campaign UI updates when the workspace signs out", async () => {
    const { result } = renderHook(() => useAdvertisingCampaignActions({
      selectedCampaign: null,
      selectedIdRef: { current: "" },
      setBusy: vi.fn(),
      setUploadProgress: vi.fn(),
      setError: vi.fn(),
      setNotice: vi.fn(),
      loadWorkspace: vi.fn(),
      loadCreatives: vi.fn(),
    }));
    await act(async () => { await result.current.submitCampaign("campaign-1"); });
    const options = vi.mocked(runAction).mock.calls[0]?.[1];
    expect(options?.shouldUpdate?.()).toBe(true);
    act(() => { result.current.invalidatePendingActions(); });
    expect(options?.shouldUpdate?.()).toBe(false);
  });

});
