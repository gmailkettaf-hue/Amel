import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, isStaleSessionRequest } from "@amal/ui";
import { useCustomerConversations } from "./useCustomerConversations";

vi.mock("@amal/ui", async () => ({
  ...(await vi.importActual<typeof import("@amal/ui")>("@amal/ui")),
  api: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
}));

beforeEach(() => {
  vi.mocked(api).mockReset();
  vi.mocked(isStaleSessionRequest).mockReturnValue(false);
});

function setup() {
  const onError = vi.fn();
  const setBusy = vi.fn();
  const setView = vi.fn();
  return { ...renderHook(() => useCustomerConversations({ onError, setBusy, setView })), onError, setBusy, setView };
}

describe("useCustomerConversations", () => {
  it("loads conversations and hidden conversations independently", async () => {
    const visible = [{ id: "c1", customer_id: "u1", artisan_id: "a1", request_id: null, last_message_at: 1 }];
    const hidden = [{ id: "c2", customer_id: "u1", artisan_id: "a2", request_id: null, last_message_at: 2 }];
    vi.mocked(api)
      .mockResolvedValueOnce({ conversations: visible } as never)
      .mockResolvedValueOnce({ conversations: hidden } as never);
    const state = setup();
    await act(async () => {
      await state.result.current.loadConversations();
      await state.result.current.loadHiddenConversations();
    });
    expect(state.result.current.conversations).toEqual(visible);
    expect(state.result.current.hiddenConversations).toEqual(hidden);
  });

  it("does not start conversation requests after unmount", async () => {
    const state = setup();
    state.unmount();
    await act(async () => {
      await state.result.current.loadConversations();
      await state.result.current.openConversation("c1");
    });
    expect(api).not.toHaveBeenCalled();
  });

  it("does not reload conversation state after a send finishes post-unmount", async () => {
    let resolveSend!: (value: unknown) => void;
    vi.mocked(api).mockImplementation((path, init) => {
      if (String(path).includes("/messages") && init?.method === "POST") {
        return new Promise(resolve => { resolveSend = resolve; }) as never;
      }
      return Promise.resolve({}) as never;
    });
    const state = setup();
    await act(async () => { await state.result.current.openConversation("c1"); });
    vi.mocked(api).mockClear();
    act(() => { state.result.current.setMessageBody("hello"); });
    let pending!: Promise<void>;
    act(() => { pending = state.result.current.sendMessage({ preventDefault: vi.fn() } as never); });
    state.unmount();
    await act(async () => { resolveSend({}); await pending; });
    expect(api).toHaveBeenCalledTimes(1);
    expect(state.setBusy).toHaveBeenCalledTimes(1);
  });

  it("opens a conversation and sends a trimmed message", async () => {
    vi.mocked(api)
      .mockResolvedValueOnce({ messages: [{ id: "m1", conversation_id: "c1", sender_id: "u1", body: "hello", created_at: 1 }] } as never)
      .mockResolvedValueOnce({} as never)
      .mockResolvedValueOnce({ messages: [] } as never)
      .mockResolvedValueOnce({ conversations: [] } as never);
    const state = setup();
    await act(async () => state.result.current.openConversation("c1"));
    expect(state.result.current.messages).toHaveLength(1);
    await act(async () => state.result.current.setMessageBody("  hi there  "));
    await act(async () => state.result.current.sendMessage({ preventDefault: vi.fn() } as never));
    expect(api).toHaveBeenCalledWith("/api/v1/conversations/c1/messages", {
      method: "POST", body: JSON.stringify({ body: "hi there" }),
    });
    expect(state.result.current.messageBody).toBe("");
  });

  it("invalidates pending conversation requests and clears private state", async () => {
    let resolveMessages!: (value: unknown) => void;
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolveMessages = resolve; }) as never);
    const state = setup();
    let pending!: Promise<void>;
    await act(async () => { pending = state.result.current.openConversation("c1"); });
    await act(async () => {
      state.result.current.invalidateConversationRequests();
      state.result.current.clearConversationState();
      resolveMessages({ messages: [{ id: "late" }] });
      await pending;
    });
    expect(state.result.current.messages).toEqual([]);
    expect(state.result.current.activeConversation).toBe("");
  });

  it("clears the active message draft when its conversation is hidden", async () => {
    vi.mocked(api).mockResolvedValue({ conversations: [] } as never);
    const state = setup();
    await act(async () => { await state.result.current.openConversation("c1"); });
    act(() => { state.result.current.setMessageBody("مسودة خاصة"); });
    await act(async () => state.result.current.hideConversation("c1"));
    expect(state.result.current.activeConversation).toBe("");
    expect(state.result.current.messageBody).toBe("");
    expect(state.result.current.messages).toEqual([]);
  });

  it("does not reload conversations after sign-out while a send is pending", async () => {
    let resolveSend!: (value: unknown) => void;
    vi.mocked(api).mockImplementation((path, init) => {
      if (String(path).includes("/messages") && init?.method === "POST") {
        return new Promise(resolve => { resolveSend = resolve; }) as never;
      }
      return Promise.resolve({}) as never;
    });
    const state = setup();
    await act(async () => { await state.result.current.openConversation("c1"); });
    vi.mocked(api).mockClear();
    act(() => { state.result.current.setMessageBody("hello"); });
    let pending!: Promise<void>;
    act(() => { pending = state.result.current.sendMessage({ preventDefault: vi.fn() } as never); });
    act(() => { state.result.current.clearConversationState(); });
    await act(async () => { resolveSend({}); await pending; });
    expect(api).toHaveBeenCalledTimes(1);
    expect(state.result.current.conversations).toEqual([]);
    expect(state.result.current.activeConversation).toBe("");
  });

  it("clears hidden threads and invalidates active conversation state", async () => {
    const state = setup();
    await act(async () => {
      state.result.current.setConversations([{ id: "visible", customer_id: "u1", artisan_id: "a1", request_id: null, last_message_at: 1 }]);
      state.result.current.setHiddenConversations([{ id: "hidden", customer_id: "u1", artisan_id: "a2", request_id: null, last_message_at: 2 }]);
      state.result.current.setShowHiddenConversations(true);
      state.result.current.setActiveConversation("hidden");
      state.result.current.setMessages([{ id: "m1", conversation_id: "hidden", sender_id: "u1", body: "private", created_at: 1 }]);
      state.result.current.setMessageBody("draft");
    });
    await act(async () => state.result.current.clearConversationState());
    expect(state.result.current.conversations).toEqual([]);
    expect(state.result.current.hiddenConversations).toEqual([]);
    expect(state.result.current.showHiddenConversations).toBe(false);
    expect(state.result.current.activeConversation).toBe("");
    expect(state.result.current.messages).toEqual([]);
    expect(state.result.current.messageBody).toBe("");
  });

  it("hides and restores conversations through their dedicated endpoints", async () => {
    vi.mocked(api).mockResolvedValue({ conversations: [] } as never);
    const state = setup();
    await act(async () => state.result.current.hideConversation("c1"));
    expect(api).toHaveBeenNthCalledWith(1, "/api/v1/conversations/c1/hide", { method: "POST", body: "{}" });
    await act(async () => state.result.current.restoreConversation("c1"));
    expect(api).toHaveBeenCalledWith("/api/v1/conversations/c1/hide", { method: "DELETE" });
  });
  it("sends only one message when the send action is triggered repeatedly", async () => {
    let resolveSend!: (value: unknown) => void;
    vi.mocked(api).mockImplementation((path, init) => {
      if (String(path).includes("/messages") && init?.method === "POST") {
        return new Promise(resolve => { resolveSend = resolve; }) as never;
      }
      return Promise.resolve({ messages: [], conversations: [] }) as never;
    });
    const state = setup();
    await act(async () => { await state.result.current.openConversation("c1"); });
    vi.mocked(api).mockClear();
    act(() => { state.result.current.setMessageBody("hello"); });
    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => {
      first = state.result.current.sendMessage({ preventDefault: vi.fn() } as never);
      second = state.result.current.sendMessage({ preventDefault: vi.fn() } as never);
    });
    expect(api).toHaveBeenCalledTimes(1);
    state.unmount();
    await act(async () => { resolveSend({}); await Promise.all([first, second]); });
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("allows a new lifecycle to send while an old lifecycle send is still pending", async () => {
    const resolvers: Array<(value: unknown) => void> = [];
    vi.mocked(api).mockImplementation((path, init) => {
      if (String(path).includes("/messages") && init?.method === "POST") {
        return new Promise(resolve => { resolvers.push(resolve); }) as never;
      }
      return Promise.resolve({ messages: [], conversations: [] }) as never;
    });
    const state = setup();
    await act(async () => { await state.result.current.openConversation("c1"); });
    vi.mocked(api).mockClear();
    act(() => { state.result.current.setMessageBody("old session"); });
    let oldSend!: Promise<void>;
    act(() => { oldSend = state.result.current.sendMessage({ preventDefault: vi.fn() } as never); });
    act(() => { state.result.current.clearConversationState(); });
    await act(async () => { await state.result.current.openConversation("c1"); });
    act(() => { state.result.current.setMessageBody("new session"); });
    let newSend!: Promise<void>;
    act(() => { newSend = state.result.current.sendMessage({ preventDefault: vi.fn() } as never); });
    expect(vi.mocked(api).mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(2);
    await act(async () => { resolvers[0]({}); await oldSend; });
    await act(async () => { resolvers[1]({}); await newSend; });
    expect(vi.mocked(api).mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(2);
  });

});
