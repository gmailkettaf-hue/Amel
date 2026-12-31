import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, runAction } from "@amal/ui";
import { useCustomerProfile } from "./useCustomerProfile";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  isStaleSessionRequest: () => false,
  runAction: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(api).mockReset();
  vi.mocked(runAction).mockReset();
});

describe("useCustomerProfile runtime validation", () => {
  it("applies a valid profile response", async () => {
    vi.mocked(api).mockResolvedValue({
      userId: "customer-1",
      preferredLanguage: "fr",
      bio: "Plombier",
    });
    const { result } = renderHook(() => useCustomerProfile({
      setBusy: vi.fn(),
      setError: vi.fn(),
      setNotice: vi.fn(),
    }));

    await act(async () => { await result.current.loadProfile(); });

    expect(result.current.preferredLanguage).toBe("fr");
    expect(result.current.customerBio).toBe("Plombier");
  });

  it("ignores a profile response that arrives after unmount", async () => {
    let resolveProfile!: (value: unknown) => void;
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolveProfile = resolve; }) as never);
    const setError = vi.fn();
    const { result, unmount } = renderHook(() => useCustomerProfile({ setBusy: vi.fn(), setError, setNotice: vi.fn() }));
    let pending!: Promise<void>;
    await act(async () => { pending = result.current.loadProfile(); });
    unmount();
    await act(async () => {
      resolveProfile({ userId: "customer-1", preferredLanguage: "fr", bio: "late" });
      await pending;
    });
    expect(setError).not.toHaveBeenCalled();
  });

  it("rejects a malformed profile response and reports a useful error", async () => {
    vi.mocked(api).mockResolvedValue({
      userId: "customer-1",
      preferredLanguage: "en",
      bio: 42,
    });
    const setError = vi.fn();
    const { result } = renderHook(() => useCustomerProfile({
      setBusy: vi.fn(),
      setError,
      setNotice: vi.fn(),
    }));

    await result.current.loadProfile();

    await waitFor(() => expect(setError).toHaveBeenCalledWith("استجابة الملف الشخصي غير صالحة."));
    expect(result.current.customerBio).toBe("");
  });
});

describe("useCustomerProfile address response validation", () => {
  it("accepts a valid address collection", async () => {
    vi.mocked(api).mockResolvedValue({
      addresses: [{
        id: "address-1",
        label: "المنزل",
        commune: "سطيف",
        addressLine: "شارع رئيسي، رقم 12",
        latitude: 36.19,
        longitude: 5.41,
        isDefault: true,
      }],
    });
    const { result } = renderHook(() => useCustomerProfile({
      setBusy: vi.fn(),
      setError: vi.fn(),
      setNotice: vi.fn(),
    }));

    await act(async () => { await result.current.loadAddresses(); });

    expect(result.current.addresses).toHaveLength(1);
    expect(result.current.addresses[0]?.id).toBe("address-1");
  });

  it("rejects malformed address collections instead of storing unchecked values", async () => {
    vi.mocked(api).mockResolvedValue({
      addresses: [{
        id: "address-1",
        label: "المنزل",
        commune: "سطيف",
        addressLine: "شارع رئيسي",
        latitude: 120,
        longitude: 5.41,
        isDefault: "yes",
      }],
    });
    const setError = vi.fn();
    const { result } = renderHook(() => useCustomerProfile({
      setBusy: vi.fn(),
      setError,
      setNotice: vi.fn(),
    }));

    await result.current.loadAddresses();

    await waitFor(() => expect(setError).toHaveBeenCalledWith("استجابة عناوين الحساب غير صالحة."));
    expect(result.current.addresses).toEqual([]);
  });
  it("invalidates profile mutation callbacks when customer requests are invalidated", async () => {
    const { result } = renderHook(() => useCustomerProfile({
      setBusy: vi.fn(), setError: vi.fn(), setNotice: vi.fn(),
    }));
    vi.mocked(runAction).mockResolvedValue(undefined);
    await act(async () => {
      await result.current.saveCustomerProfile({ preventDefault: vi.fn() } as never);
    });
    const options = vi.mocked(runAction).mock.calls[0]?.[1];
    expect(options?.shouldUpdate?.()).toBe(true);
    act(() => { result.current.invalidateRequests(); });
    expect(options?.shouldUpdate?.()).toBe(false);
  });

});
