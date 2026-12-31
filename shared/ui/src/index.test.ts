import { afterEach, describe, expect, it, vi } from "vitest";
import { api, clearSession, parseAmalSession, restoreSession, safeMediaUrl, setSession, type AmalSession } from "./index";

const oldSession: AmalSession = {
  accessToken: "old-access-token",
  tokenType: "Bearer",
  expiresIn: 300,
  user: { id: "01ARZ3NDEKTSV4RRFFQ69G5FC1", phone: null, displayName: "Test", roles: ["customer"] },
};
const newSession: AmalSession = {
  ...oldSession,
  accessToken: "new-access-token",
};

function mockStorage() {
  const values = new Map<string, string>([
    ["amal.refresh.v1", "legacy-refresh-token-to-remove"],
    ["amal.core-gateway.v1", "1"],
  ]);
  return {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { values.set(key, value); }),
    removeItem: vi.fn((key: string) => { values.delete(key); }),
  };
}

afterEach(() => {
  vi.useRealTimers();
  clearSession();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("shared API client", () => {
  it("sends request IDs and retries an absolute Community API URL once after session refresh", async () => {
    const storage = mockStorage();
    vi.stubGlobal("localStorage", storage);
    setSession(oldSession);
    const snapshots: Array<{ url: string; headers: Headers; credentials: RequestCredentials | undefined }> = [];
    const responses = [
      new Response(JSON.stringify({ detail: "expired" }), { status: 401 }),
      new Response(JSON.stringify(newSession), { status: 200, headers: { "Content-Type": "application/json" } }),
      new Response(JSON.stringify({ items: [] }), { status: 200, headers: { "Content-Type": "application/json" } }),
    ];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      snapshots.push({ url: String(input), headers: new Headers(init?.headers), credentials: init?.credentials });
      const response = responses.shift();
      if (!response) throw new Error("Unexpected extra fetch");
      return response;
    });
    vi.stubGlobal("fetch", fetchMock);

    const url = "https://amal-community-backend.wissal-algeria.workers.dev/api/v1/community/feed";
    const result = await api<{ items: unknown[] }>(url);
    expect(result).toEqual({ items: [] });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(snapshots[0]?.url).toBe(url);
    expect(snapshots[1]?.url).toContain("/api/v1/accounts/refresh");
    expect(snapshots[2]?.url).toBe(url);
    expect(snapshots[0]?.headers.get("X-Request-Id")).toBeTruthy();
    expect(snapshots[2]?.headers.get("X-Request-Id")).toBe(snapshots[0]?.headers.get("X-Request-Id"));
    expect(snapshots[0]?.credentials).toBe("omit");
    expect(snapshots[1]?.credentials).toBe("include");
    expect(snapshots[2]?.credentials).toBe("omit");
    expect(snapshots[0]?.headers.get("Authorization")).toBe("Bearer old-access-token");
    expect(snapshots[2]?.headers.get("Authorization")).toBe("Bearer new-access-token");
  });

  it("includes cookies only for same-origin API requests", async () => {
    vi.stubGlobal("localStorage", mockStorage());
    setSession(oldSession);
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 })));
    vi.stubGlobal("fetch", fetchMock);

    await api("/api/v1/catalog/categories");
    await api("https://amal-community-backend.wissal-algeria.workers.dev/api/v1/community/feed");

    expect(fetchMock.mock.calls[0]?.[1]?.credentials).toBe("include");
    expect(fetchMock.mock.calls[1]?.[1]?.credentials).toBe("omit");
  });
  it("times out a stalled API request with clear retry guidance", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("localStorage", mockStorage());
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    }));
    vi.stubGlobal("fetch", fetchMock);

    const pending = api("https://amal-backend-staging.wissal-algeria.workers.dev/api/v1/catalog/categories");
    const assertion = expect(pending).rejects.toThrow("انتهت مهلة الاتصال بالخادم. احتفظ بمدخلاتك وأعد المحاولة.");
    await vi.advanceTimersByTimeAsync(20_000);
    await assertion;
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("preserves an explicit caller abort signal", async () => {
    const storage = {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    };
    vi.stubGlobal("localStorage", storage);
    const controller = new AbortController();
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    }));
    vi.stubGlobal("fetch", fetchMock);

    const pending = api("https://amal-backend-staging.wissal-algeria.workers.dev/api/v1/catalog/categories", { signal: controller.signal });
    const assertion = expect(pending).rejects.toThrow("Aborted");
    controller.abort();
    await assertion;
  });

  it("gives explicit retry guidance for a rate-limited API response", async () => {
    vi.stubGlobal("localStorage", {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response("Rate limited", { status: 429, headers: { "Content-Type": "text/plain" } }),
    ));

    await expect(api("https://amal-backend-staging.wissal-algeria.workers.dev/api/v1/catalog/categories"))
      .rejects.toThrow("تجاوزت الخدمة الحد المؤقت للطلبات. انتظر قليلاً ثم أعد المحاولة.");
  });

  it("does not invalidate anonymous public requests when no gateway session exists", async () => {
    vi.stubGlobal("localStorage", {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ items: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const publicRequest = api<{ items: unknown[] }>("/api/v1/reels/feed?limit=20");
    await expect(restoreSession()).resolves.toBeNull();
    await expect(publicRequest).resolves.toEqual({ items: [] });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("does not retry a 401 when there is no refresh session", async () => {
    const storage = {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    };
    vi.stubGlobal("localStorage", storage);
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ detail: "expired" }), { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(api("https://amal-community-backend.wissal-algeria.workers.dev/api/v1/community/feed"))
      .rejects.toThrow("انتهت الجلسة");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("never persists a refresh token when the auth service returns a transient 5xx", async () => {
    const storage = mockStorage();
    vi.stubGlobal("localStorage", storage);
    setSession(oldSession);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: "expired" }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: "temporarily unavailable" }), { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(api("https://amal-community-backend.wissal-algeria.workers.dev/api/v1/community/feed"))
      .rejects.toThrow("خدمة تسجيل الدخول غير متاحة مؤقتاً");
    expect(storage.getItem("amal.refresh.v1")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("never persists a refresh token when session refresh fails because the network is offline", async () => {
    const storage = mockStorage();
    vi.stubGlobal("localStorage", storage);
    setSession(oldSession);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: "expired" }), { status: 401 }))
      .mockRejectedValueOnce(new TypeError("fetch failed"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(api("https://amal-community-backend.wissal-algeria.workers.dev/api/v1/community/feed"))
      .rejects.toThrow("تعذر الاتصال بخدمة تجديد الجلسة");
    expect(storage.getItem("amal.refresh.v1")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

});

describe("runtime session validation", () => {
  it("accepts a complete session payload from the authentication API", () => {
    expect(parseAmalSession(oldSession)).toEqual(oldSession);
  });

  it("rejects incomplete or malformed session payloads before storing them", () => {
    expect(() => parseAmalSession({ ...oldSession, accessToken: "" })).toThrow("استجابة جلسة الدخول غير صالحة");
    expect(() => parseAmalSession({ ...oldSession, refreshToken: null })).toThrow("استجابة جلسة الدخول غير صالحة");
    expect(() => parseAmalSession({ ...oldSession, expiresIn: Number.NaN })).toThrow("استجابة جلسة الدخول غير صالحة");
    expect(() => parseAmalSession({ ...oldSession, user: { ...oldSession.user, roles: [] } })).toThrow("استجابة جلسة الدخول غير صالحة");
    expect(() => parseAmalSession({ ...oldSession, user: { ...oldSession.user, roles: ["customer", 7] } }))
      .toThrow("استجابة جلسة الدخول غير صالحة");
  });
});

describe("safe media URL validation", () => {
  it("allows absolute HTTP(S) URLs and application-relative media paths", () => {
    expect(safeMediaUrl("https://cdn.example/video.mp4")).toBe("https://cdn.example/video.mp4");
    expect(safeMediaUrl("/artisans/portfolio/item.jpg")).toBe("/artisans/portfolio/item.jpg");
    expect(safeMediaUrl("/api/v1/reels/media/asset-1")).toBe("/api/v1/reels/media/asset-1");
  });

  it("rejects unsafe schemes, protocol-relative URLs, traversal, and malformed paths", () => {
    expect(safeMediaUrl("javascript:alert(1)")).toBeUndefined();
    expect(safeMediaUrl("data:text/html,evil")).toBeUndefined();
    expect(safeMediaUrl("//evil.example/image.jpg")).toBeUndefined();
    expect(safeMediaUrl("/artisans/../private/file.jpg")).toBeUndefined();
    expect(safeMediaUrl("/artisans/%2e%2e/private/file.jpg")).toBeUndefined();
    expect(safeMediaUrl("/artisans/%ZZ/file.jpg")).toBeUndefined();
    expect(safeMediaUrl("/artisans\\\\private\\\\file.jpg")).toBeUndefined();
    expect(safeMediaUrl(null)).toBeUndefined();
  });
});
