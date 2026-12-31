import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, isStaleSessionRequest, runAction } from "@amal/ui";
import { useCustomerServiceActions } from "./useCustomerServiceActions";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
  runAction: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(api).mockReset();
  vi.mocked(isStaleSessionRequest).mockReturnValue(false);
  vi.mocked(runAction).mockReset();
  vi.mocked(runAction).mockImplementation(async (action, options) => {
    const value = await action();
    if (options.shouldUpdate?.() ?? true) await options.onSuccess?.(value);
    return value;
  });
});

function setup() {
  const setCategoryId = vi.fn();
  const setRequestTitle = vi.fn();
  const setRequestDescription = vi.fn();
  const setRequestCommune = vi.fn();
  const setBusy = vi.fn();
  const setError = vi.fn();
  const setNotice = vi.fn();
  const setView = vi.fn();
  const loadRequests = vi.fn().mockResolvedValue(undefined);
  const state = renderHook(() => useCustomerServiceActions({
    categoryId: "cat-1",
    requestTitle: "إصلاح",
    requestDescription: "وصف",
    requestCommune: "العلمة",
    reviewRatings: { "service-1": "5" },
    reviewComments: { "service-1": "ممتاز" },
    setCategoryId, setRequestTitle, setRequestDescription, setRequestCommune,
    setBusy, setError, setNotice, setView, loadRequests,
  }));
  return { ...state, setCategoryId, setRequestTitle, setRequestDescription, setRequestCommune, setNotice, setView, loadRequests };
}

describe("useCustomerServiceActions", () => {
  it("loads quotes and ignores obsolete responses", async () => {
    const { result } = setup();
    vi.mocked(api).mockResolvedValue({ quotes: [{ id: "q1" }] } as never);
    await act(async () => result.current.loadQuotes("request-1"));
    expect(api).toHaveBeenCalledWith("/api/v1/quotes/request/request-1");
    expect(result.current.quotes["request-1"]).toEqual([{ id: "q1" }]);
  });

  it("creates a service request and resets the draft after success", async () => {
    vi.mocked(api).mockResolvedValue({ id: "request-1" } as never);
    const state = setup();
    const event = { preventDefault: vi.fn() } as unknown as React.FormEvent;
    await act(async () => state.result.current.createRequest(event));
    expect(event.preventDefault).toHaveBeenCalled();
    expect(api).toHaveBeenCalledWith("/api/v1/requests", {
      method: "POST",
      body: JSON.stringify({ categoryId: "cat-1", title: "إصلاح", description: "وصف", commune: "العلمة" }),
    });
    expect(state.setCategoryId).toHaveBeenCalledWith("");
    expect(state.setRequestTitle).toHaveBeenCalledWith("");
    expect(state.setRequestDescription).toHaveBeenCalledWith("");
    expect(state.setRequestCommune).toHaveBeenCalledWith("");
    expect(state.setNotice).toHaveBeenCalledWith("تم إرسال طلبك بنجاح: request-1");
    expect(state.loadRequests).toHaveBeenCalled();
    expect(state.setView).toHaveBeenCalledWith("home");
  });

  it("submits a review and completes a service with refreshed requests", async () => {
    vi.mocked(api).mockResolvedValue({} as never);
    const state = setup();
    await act(async () => state.result.current.submitReview({ preventDefault: vi.fn() } as unknown as React.FormEvent, "service-1"));
    expect(api).toHaveBeenNthCalledWith(1, "/api/v1/reviews", {
      method: "POST",
      body: JSON.stringify({ serviceId: "service-1", rating: 5, comment: "ممتاز" }),
    });
    await act(async () => state.result.current.completeService("service-1"));
    expect(api).toHaveBeenNthCalledWith(2, "/api/v1/services/service-1/status", {
      method: "PATCH", body: JSON.stringify({ status: "completed" }),
    });
    expect(state.loadRequests).toHaveBeenCalledTimes(2);
  });

  it("clears cached quotes when customer state is reset", async () => {
    vi.mocked(api).mockResolvedValue({ quotes: [{ id: "q1" }] } as never);
    const { result } = setup();
    await act(async () => result.current.loadQuotes("request-1"));
    await act(async () => result.current.resetQuotes());
    expect(result.current.quotes).toEqual({});
  });
  it("does not complete a service mutation after customer state is reset", async () => {
    let resolveRequest!: (value: unknown) => void;
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolveRequest = resolve; }) as never);
    const state = setup();
    let pending!: Promise<void>;
    act(() => {
      pending = state.result.current.createRequest({ preventDefault: vi.fn() } as never);
    });
    act(() => { state.result.current.resetQuotes(); });
    await act(async () => { resolveRequest({ id: "late-request" }); await pending; });
    expect(state.setNotice).not.toHaveBeenCalled();
    expect(state.setCategoryId).not.toHaveBeenCalled();
    expect(state.loadRequests).not.toHaveBeenCalled();
    expect(state.setView).not.toHaveBeenCalled();
  });

  it("does not apply an old quote response when the same request is loaded after reset", async () => {
    const resolvers: Array<(value: unknown) => void> = [];
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolvers.push(resolve); }) as never);
    const { result } = setup();
    let oldLoad!: Promise<void>;
    let newLoad!: Promise<void>;
    act(() => { oldLoad = result.current.loadQuotes("request-1"); });
    act(() => { result.current.resetQuotes(); });
    act(() => { newLoad = result.current.loadQuotes("request-1"); });
    await act(async () => {
      resolvers[0]({ quotes: [{ id: "old-quote" }] });
      await oldLoad;
    });
    expect(result.current.quotes).toEqual({});
    await act(async () => {
      resolvers[1]({ quotes: [{ id: "new-quote" }] });
      await newLoad;
    });
    expect(result.current.quotes["request-1"]).toEqual([{ id: "new-quote" }]);
  });

});
