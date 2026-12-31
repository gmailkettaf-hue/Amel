import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@amal/ui";
import { useCustomerProfile } from "./useCustomerProfile";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  isStaleSessionRequest: () => false,
  runAction: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(api).mockReset();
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

    await result.current.loadProfile();

    expect(result.current.preferredLanguage).toBe("fr");
    expect(result.current.customerBio).toBe("Plombier");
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
