import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "@amal/ui";
import { useArtisanMessaging } from "./useArtisanMessaging";

vi.mock("@amal/ui", () => ({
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
    act(() => {
      result.current.setActiveConversation("conversation-1");
      result.current.setMessageBody("hello");
    });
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
    act(() => {
      result.current.setActiveConversation("conversation-1");
      result.current.setMessageBody("hello");
    });
    unmount();
    await act(async () => {
      await result.current.sendMessage({ preventDefault: vi.fn() } as never);
    });
    expect(api).not.toHaveBeenCalled();
  });
});
