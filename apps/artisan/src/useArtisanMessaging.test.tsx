import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "@amal/ui";
import { useArtisanMessaging } from "./useArtisanMessaging";

vi.mock("@amal/ui", async () => ({
  ...(await vi.importActual<typeof import("@amal/ui")>("@amal/ui")),
  api: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
}));

afterEach(() => vi.clearAllMocks());

describe("artisan messaging", () => {
  it("sends only one request when the send action is triggered repeatedly", async () => {
    let resolveSend!: () => void;
    vi.mocked(api).mockImplementation((path, init) => {
      if (String(path).includes("/messages") && init?.method === "POST") {
        return new Promise(resolve => { resolveSend = () => resolve({}); }) as never;
      }
      return Promise.resolve({ messages: [], conversations: [] }) as never;
    });
    const { result, unmount } = renderHook(() => useArtisanMessaging({
      load: vi.fn().mockResolvedValue(undefined),
      setBusy: vi.fn(),
      setError: vi.fn(),
    }));
    await act(async () => { await result.current.openConversation("conversation-1"); });
    vi.mocked(api).mockClear();
    act(() => { result.current.setMessageBody("hello"); });
    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => {
      first = result.current.sendMessage({ preventDefault: vi.fn() } as never);
      second = result.current.sendMessage({ preventDefault: vi.fn() } as never);
    });
    expect(api).toHaveBeenCalledTimes(1);
    unmount();
    await act(async () => { resolveSend(); await Promise.all([first, second]); });
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("does not start a send after unmount", async () => {
    const { result, unmount } = renderHook(() => useArtisanMessaging({
      load: vi.fn(), setBusy: vi.fn(), setError: vi.fn(),
    }));
    await act(async () => { await result.current.openConversation("conversation-1"); });
    vi.mocked(api).mockClear();
    act(() => { result.current.setMessageBody("hello"); });
    unmount();
    await act(async () => {
      await result.current.sendMessage({ preventDefault: vi.fn() } as never);
    });
    expect(api).not.toHaveBeenCalled();
  });
  it("allows a new lifecycle to send while an old lifecycle send is still pending", async () => {
    const resolvers: Array<(value: unknown) => void> = [];
    vi.mocked(api).mockImplementation((path, init) => {
      if (String(path).includes("/messages") && init?.method === "POST") {
        return new Promise(resolve => { resolvers.push(resolve); }) as never;
      }
      return Promise.resolve({ messages: [], conversations: [] }) as never;
    });
    const { result } = renderHook(() => useArtisanMessaging({
      load: vi.fn().mockResolvedValue(undefined), setBusy: vi.fn(), setError: vi.fn(),
    }));
    await act(async () => { await result.current.openConversation("c1"); });
    vi.mocked(api).mockClear();
    act(() => { result.current.setMessageBody("old session"); });
    let oldSend!: Promise<void>;
    act(() => { oldSend = result.current.sendMessage({ preventDefault: vi.fn() } as never); });
    act(() => { result.current.reset(); });
    await act(async () => { await result.current.openConversation("c1"); });
    act(() => { result.current.setMessageBody("new session"); });
    let newSend!: Promise<void>;
    act(() => { newSend = result.current.sendMessage({ preventDefault: vi.fn() } as never); });
    expect(vi.mocked(api).mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(2);
    await act(async () => { resolvers[0]({}); await oldSend; });
    await act(async () => { resolvers[1]({}); await newSend; });
    expect(vi.mocked(api).mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(2);
  });

  it("does not report a send failure after the messaging state is reset", async () => {
    let rejectSend!: (error: Error) => void;
    const setError = vi.fn();
    const { result } = renderHook(() => useArtisanMessaging({
      load: vi.fn(), setBusy: vi.fn(), setError,
    }));
    vi.mocked(api).mockResolvedValueOnce({ messages: [] } as never);
    await act(async () => { await result.current.openConversation("conversation-1"); });
    vi.mocked(api).mockClear();
    vi.mocked(api).mockImplementation(() =>
      new Promise((_, reject) => { rejectSend = reject; }) as never,
    );
    act(() => { result.current.setMessageBody("hello"); });
    let pending!: Promise<void>;
    act(() => { pending = result.current.sendMessage({ preventDefault: vi.fn() } as never); });
    setError.mockClear();
    act(() => { result.current.reset(); });
    await act(async () => { rejectSend(new Error("late failure")); await pending; });
    expect(setError).not.toHaveBeenCalledWith("late failure");
  });

});
