import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, runAction } from "@amal/ui";
import { useArtisanMutations } from "./useArtisanMutations";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  runAction: vi.fn(),
}));

afterEach(() => vi.clearAllMocks());

function setup() {
  const state = {
    profile: null,
    displayName: "Artisan",
    bio: "",
    commune: "Setif",
    years: "2",
    categoryId: "category-1",
    title: "Service",
    description: "Description",
    priceMin: "",
    priceMax: "",
    quoteAmount: { "request-1": "1000" },
    quoteDays: {},
    quoteText: {},
    setBusy: vi.fn(),
    setError: vi.fn(),
    setNotice: vi.fn(),
    setProfile: vi.fn(),
    setTitle: vi.fn(),
    setDescription: vi.fn(),
    setPriceMin: vi.fn(),
    setPriceMax: vi.fn(),
    setRequests: vi.fn(),
    load: vi.fn().mockResolvedValue(undefined),
  };
  return { ...renderHook(() => useArtisanMutations(state)), state };
}

describe("artisan mutation lifecycle", () => {
  it("submits at most one quote per request while the first submission is pending", async () => {
    let resolveAction!: () => void;
    vi.mocked(runAction).mockImplementation((() =>
      new Promise<void>(resolve => { resolveAction = resolve; })) as typeof runAction);
    const { result, unmount } = setup();
    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => {
      first = result.current.submitQuote({ preventDefault: vi.fn() } as never, "request-1");
      second = result.current.submitQuote({ preventDefault: vi.fn() } as never, "request-1");
    });
    expect(runAction).toHaveBeenCalledOnce();
    unmount();
    await act(async () => { resolveAction(); await Promise.all([first, second]); });
  });

  it("does not start offering creation after unmount", async () => {
    const { result, unmount } = setup();
    unmount();
    await act(async () => { await result.current.add({ preventDefault: vi.fn() } as never); });
    expect(runAction).not.toHaveBeenCalled();
    expect(api).not.toHaveBeenCalled();
  });
  it("does not run a mutation success callback after sign-out invalidates the generation", async () => {
    let finish!: () => void;
    const state = setup();
    vi.mocked(runAction).mockImplementation((async (_action, options) => {
      await new Promise<void>(resolve => { finish = resolve; });
      if (options.shouldUpdate?.()) await options.onSuccess?.({} as never);
    }) as typeof runAction);
    let pending!: Promise<void>;
    act(() => { pending = state.result.current.save({ preventDefault: vi.fn() } as never); });
    act(() => { state.result.current.invalidatePendingActions(); });
    finish();
    await act(async () => { await pending; });
    expect(state.state.load).not.toHaveBeenCalled();
    expect(state.state.setNotice).not.toHaveBeenCalled();
  });

});
