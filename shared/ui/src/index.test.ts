import { afterEach, describe, expect, it, vi } from "vitest";
import { api, clearSession, setSession, type AmalSession } from "./index";

const oldSession: AmalSession = {
  accessToken: "old-access-token",
  refreshToken: "old-refresh-token",
  tokenType: "Bearer",
  expiresIn: 300,
  user: { id: "01ARZ3NDEKTSV4RRFFQ69G5FC1", phone: null, displayName: "Test", roles: ["customer"] },
};
const newSession: AmalSession = {
  ...oldSession,
  accessToken: "new-access-token",
  refreshToken: "new-refresh-token",
};

function mockStorage() {
  const values = new Map<string, string>([
    ["amal.refresh.v1", "old-refresh-token"],
    ["amal.core-gateway.v1", "1"],
  ]);
  return {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { values.set(key, value); }),
    removeItem: vi.fn((key: string) => { values.delete(key); }),
  };
}

afterEach(() => {
  clearSession();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("shared API client", () => {
  it("sends request IDs and retries an absolute Community API URL once after session refresh", async () => {
    const storage = mockStorage();
    vi.stubGlobal("localStorage", storage);
    setSession(oldSession);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: "expired" }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(newSession), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: [] }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await api<{ items: unknown[] }>("https://amal-community-backend.wissal-algeria.workers.dev/api/v1/community/feed");
    expect(result).toEqual({ items: [] });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const first = fetchMock.mock.calls[0]!;
    const refresh = fetchMock.mock.calls[1]!;
    const retry = fetchMock.mock.calls[2]!;
    expect(first[0]).toBe("https://amal-community-backend.wissal-algeria.workers.dev/api/v1/community/feed");
    expect(refresh[0]).toContain("/api/v1/accounts/refresh");
    expect(retry[0]).toBe(first[0]);
    const firstHeaders = new Headers((first[1] as RequestInit).headers);
    const retryHeaders = new Headers((retry[1] as RequestInit).headers);
    expect(firstHeaders.get("X-Request-Id")).toBeTruthy();
    expect(retryHeaders.get("X-Request-Id")).toBe(firstHeaders.get("X-Request-Id"));
    expect(firstHeaders.get("Authorization")).toBe("Bearer old-access-token");
    expect(retryHeaders.get("Authorization")).toBe("Bearer new-access-token");
  });

  it("does not loop when refresh fails after a 401", async () => {
    const storage = {
      getItem: vi.fn(() => "old-refresh-token"),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    };
    vi.stubGlobal("localStorage", storage);
    setSession(oldSession);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: "expired" }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: "refresh rejected" }), { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(api("https://amal-community-backend.wissal-algeria.workers.dev/api/v1/community/feed"))
      .rejects.toThrow("تغيرت الجلسة");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(storage.removeItem).toHaveBeenCalledWith("amal.refresh.v1");
  });
});
