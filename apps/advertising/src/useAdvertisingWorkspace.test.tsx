import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, logout, restoreSession } from "@amal/ui";
import { useAdvertisingWorkspace } from "./useAdvertisingWorkspace";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  logout: vi.fn(),
  restoreSession: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
}));

vi.mock("./useAdvertisingCampaignActions", () => ({
  useAdvertisingCampaignActions: () => ({}),
}));

beforeEach(() => {
  vi.mocked(api).mockReset();
  vi.mocked(logout).mockReset();
  vi.mocked(restoreSession).mockResolvedValue(null);
});

afterEach(() => vi.restoreAllMocks());

describe("advertising workspace lifecycle", () => {
  it("does not start workspace loading after unmount", async () => {
    const { result, unmount } = renderHook(() => useAdvertisingWorkspace());
    const loadWorkspace = result.current.loadWorkspace;
    unmount();

    await act(async () => { await loadWorkspace(); });

    expect(api).not.toHaveBeenCalled();
  });

  it("does not start sign-out after unmount", async () => {
    const { result, unmount } = renderHook(() => useAdvertisingWorkspace());
    const signOut = result.current.signOut;
    unmount();

    await act(async () => { await signOut(); });

    expect(logout).not.toHaveBeenCalled();
  });
});
