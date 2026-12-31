import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "@amal/ui";
import { useArtisanMessaging } from "./useArtisanMessaging";
import { useArtisanNotifications } from "./useArtisanNotifications";

vi.mock("@amal/ui", async () => ({
  ...(await vi.importActual<typeof import("@amal/ui")>("@amal/ui")),
  api: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
}));

afterEach(() => vi.clearAllMocks());

describe("artisan communication hooks", () => {
  it("ignores a late message response after switching conversations", async () => {
    let resolveFirst!: (value: { messages: { id: string; conversation_id: string; sender_id: string; body: string; created_at: number }[] }) => void;
    vi.mocked(api).mockImplementation((path) => {
      if (String(path).includes("/first/")) {
        return new Promise((resolve) => { resolveFirst = resolve; }) as never;
      }
      return Promise.resolve({
        messages: [{
          id: "second-message",
          conversation_id: "second",
          sender_id: "customer",
          body: "الرسالة الأحدث",
          created_at: 2,
        }],
      }) as never;
    });

    const { result } = renderHook(() =>
      useArtisanMessaging({
        load: vi.fn().mockResolvedValue(undefined),
        setBusy: vi.fn(),
        setError: vi.fn(),
      }),
    );

    await act(async () => {
      void result.current.openConversation("first");
      await result.current.openConversation("second");
    });
    await act(async () => {
      resolveFirst({
        messages: [{
          id: "first-message",
          conversation_id: "first",
          sender_id: "customer",
          body: "استجابة قديمة",
          created_at: 1,
        }],
      });
    });

    expect(result.current.activeConversation).toBe("second");
    expect(result.current.messages.map((message) => message.body)).toEqual(["الرسالة الأحدث"]);
  });

  it("deduplicates pending reads and decrements the unread count once", async () => {
    let resolveRead!: () => void;
    vi.mocked(api).mockImplementation(() =>
      new Promise((resolve) => { resolveRead = () => resolve({} as never); }) as never,
    );

    const { result } = renderHook(() =>
      useArtisanNotifications({ setError: vi.fn() }),
    );

    act(() => {
      result.current.setNotifications([{
        id: "notification-1",
        type: "request",
        title: "طلب جديد",
        body: "لديك طلب",
        read_at: null,
        created_at: 1,
      }]);
      result.current.setUnreadNotificationCount(1);
    });

    act(() => {
      void result.current.markNotificationRead("notification-1");
      void result.current.markNotificationRead("notification-1");
    });
    expect(api).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveRead();
    });
    await waitFor(() => expect(result.current.unreadNotificationCount).toBe(0));
    expect(result.current.notifications[0].read_at).not.toBeNull();
  });
  it("does not restore a notification after the hook is reset", async () => {
    let resolveRead!: () => void;
    vi.mocked(api).mockImplementation(() =>
      new Promise((resolve) => { resolveRead = () => resolve({} as never); }) as never,
    );
    const { result } = renderHook(() =>
      useArtisanNotifications({ setError: vi.fn() }),
    );
    act(() => {
      result.current.setNotifications([{
        id: "notification-2",
        type: "request",
        title: "طلب",
        body: "تفاصيل",
        read_at: null,
        created_at: 1,
      }]);
      result.current.setUnreadNotificationCount(1);
    });
    act(() => { void result.current.markNotificationRead("notification-2"); });
    act(() => { result.current.reset(); });
    await act(async () => { resolveRead(); });
    expect(result.current.notifications).toEqual([]);
    expect(result.current.unreadNotificationCount).toBe(0);
  });

  it("ignores a conversation response that arrives after unmount", async () => {
    let resolveMessages!: (value: { messages: [] }) => void;
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolveMessages = resolve; }) as never);
    const setError = vi.fn();
    const { result, unmount } = renderHook(() => useArtisanMessaging({
      load: vi.fn(), setBusy: vi.fn(), setError,
    }));
    let pending!: Promise<void>;
    act(() => { pending = result.current.openConversation("conversation-1"); });
    unmount();
    await act(async () => { resolveMessages({ messages: [] }); await pending; });
    expect(setError).not.toHaveBeenCalled();
  });

  it("does not refresh a signed-out conversation after a pending send", async () => {
    let resolveSend!: () => void;
    vi.mocked(api).mockImplementation((path, init) => {
      if (String(path).includes("/messages") && init?.method === "POST") {
        return new Promise((resolve) => { resolveSend = () => resolve({} as never); }) as never;
      }
      return Promise.resolve({ messages: [] }) as never;
    });
    const load = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() =>
      useArtisanMessaging({ load, setBusy: vi.fn(), setError: vi.fn() }),
    );
    await act(async () => { await result.current.openConversation("conversation-1"); });
    act(() => { result.current.setMessageBody("رسالة قيد الإرسال"); });
    let sendPromise!: Promise<void>;
    act(() => {
      sendPromise = result.current.sendMessage({ preventDefault: vi.fn() } as never);
    });
    act(() => { result.current.reset(); });
    await act(async () => {
      resolveSend();
      await sendPromise;
    });
    expect(load).not.toHaveBeenCalled();
    expect(result.current.activeConversation).toBe("");
    expect(result.current.messageBody).toBe("");
  });

});
