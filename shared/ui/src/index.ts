import React from "react";
export type AmalSession = { accessToken: string; refreshToken: string; tokenType: "Bearer"; expiresIn: number; user: { id: string; phone: string; displayName: string; roles: string[] } };
export class StaleSessionRequestError extends Error {
  constructor() {
    super("تغيرت الجلسة أثناء تنفيذ الطلب. حدّث البيانات وحاول مجدداً.");
    this.name = "StaleSessionRequestError";
  }
}
export function isStaleSessionRequest(error: unknown): boolean {
  return error instanceof StaleSessionRequestError;
}
let accessToken: string | null = null;
let sessionVersion = 0;
let refreshInFlight: Promise<AmalSession | null> | null = null;
const REFRESH_KEY = "amal.refresh.v1";
const NO_REFRESH_PATHS = new Set(["/api/v1/accounts/login", "/api/v1/accounts/register", "/api/v1/accounts/verify-otp", "/api/v1/accounts/refresh"]);
const configuredApiBase = (import.meta as ImportMeta & { env?: { VITE_API_BASE_URL?: string } }).env?.VITE_API_BASE_URL?.trim();
const API_BASE = configuredApiBase ? configuredApiBase.replace(/\/+$/, "") : "";
export function getRefreshToken(): string | null { try { return localStorage.getItem(REFRESH_KEY); } catch { return null; } }
export function setSession(session: AmalSession): void { sessionVersion += 1; refreshInFlight = null; accessToken = session.accessToken; try { localStorage.setItem(REFRESH_KEY, session.refreshToken); } catch { /* storage may be unavailable */ } }
export function clearSession(): void { sessionVersion += 1; accessToken = null; refreshInFlight = null; try { localStorage.removeItem(REFRESH_KEY); } catch { /* storage may be unavailable */ } }
export function hasSession(): boolean { return Boolean(accessToken || getRefreshToken()); }
export async function restoreSession(): Promise<AmalSession | null> {
  const token = getRefreshToken();
  if (!token) return null;
  if (!refreshInFlight) {
    const requestVersion = sessionVersion;
    const request = fetch(`${API_BASE}/api/v1/accounts/refresh`, { method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" }, body: JSON.stringify({ refreshToken: token }) })
      .then(async response => {
        if (!response.ok) throw new Error("انتهت الجلسة، يرجى تسجيل الدخول مجدداً");
        const session = await response.json() as AmalSession;
        if (sessionVersion !== requestVersion || getRefreshToken() !== token) return null;
        setSession(session);
        return session;
      })
      .catch(error => {
        if (sessionVersion === requestVersion && getRefreshToken() === token) clearSession();
        throw error;
      })
      .finally(() => { if (refreshInFlight === request) refreshInFlight = null; });
    refreshInFlight = request;
  }
  return refreshInFlight;
}
function createIdempotencyKey(): string {
  const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  let timestamp = Date.now();
  let timePart = "";
  for (let index = 0; index < 10; index += 1) {
    timePart = alphabet[timestamp % 32] + timePart;
    timestamp = Math.floor(timestamp / 32);
  }
  const random = new Uint8Array(10);
  globalThis.crypto.getRandomValues(random);
  let randomPart = "";
  for (let group = 0; group < 16; group += 1) {
    let value = 0;
    for (let bit = 0; bit < 5; bit += 1) {
      const bitIndex = group * 5 + bit;
      value = (value << 1) | ((random[bitIndex >> 3] >> (7 - (bitIndex & 7))) & 1);
    }
    randomPart += alphabet[value];
  }
  return timePart + randomPart;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const requestVersion = sessionVersion;
  let expectedSessionVersion = requestVersion;
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  const method = (init.method ?? "GET").toUpperCase();
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method) && !headers.has("Idempotency-Key")) {
    headers.set("Idempotency-Key", createIdempotencyKey());
  }
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  let response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (response.status === 401 && requestVersion === sessionVersion && getRefreshToken() && !NO_REFRESH_PATHS.has(path)) {
    try {
      const session = await restoreSession();
      if (session && getRefreshToken() === session.refreshToken && accessToken === session.accessToken) {
        expectedSessionVersion = sessionVersion;
        headers.set("Authorization", `Bearer ${session.accessToken}`);
        response = await fetch(`${API_BASE}${path}`, { ...init, headers });
      }
    } catch { /* the original 401 is returned below */ }
  }
  if (sessionVersion !== expectedSessionVersion) {
    throw new StaleSessionRequestError();
  }
  if (!response.ok) {
    let message = `تعذر إكمال الطلب (${response.status})`;
    try { const body = await response.json() as { detail?: string; title?: string; message?: string }; message = body.detail ?? body.title ?? body.message ?? message; } catch { /* non-JSON error */ }
    if (sessionVersion !== expectedSessionVersion) throw new StaleSessionRequestError();
    throw new Error(message);
  }
  if (response.status === 204) return undefined as T;
  const result = await response.json() as T;
  if (sessionVersion !== expectedSessionVersion) throw new StaleSessionRequestError();
  return result;
}
export async function authenticate(path: "/api/v1/accounts/login" | "/api/v1/accounts/verify-otp", body: unknown): Promise<AmalSession> {
  const session = await api<AmalSession>(path, { method: "POST", body: JSON.stringify(body) });
  setSession(session);
  return session;
}
export async function logout(): Promise<void> {
  const token = getRefreshToken();
  clearSession();
  if (token) {
    try {
      await fetch(`${API_BASE}/api/v1/accounts/logout`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refreshToken: token }) });
    } catch {
      // Local credentials are already cleared; a network failure must not block local sign-out.
    }
  }
}


/** Prevents an uncaught React render error from leaving an app as a blank screen. */
export class AppErrorBoundary extends React.Component<React.PropsWithChildren, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error("AMAL app render failed:", error);
  }

  render() {
    if (this.state.hasError) {
      return React.createElement(
        "main",
        {
          dir: "rtl",
          role: "alert",
          style: {
            minHeight: "100vh",
            display: "grid",
            placeItems: "center",
            padding: 24,
            background: "#f3f8ff",
            color: "#203247",
            fontFamily: "Tahoma, sans-serif",
            textAlign: "center",
          },
        },
        React.createElement(
          "section",
          null,
          React.createElement("h1", null, "تعذر تحميل التطبيق"),
          React.createElement("p", null, "حدث خطأ غير متوقع أثناء عرض التطبيق. أعد تحميل الصفحة للمحاولة مجدداً."),
          React.createElement(
            "button",
            {
              type: "button",
              onClick: () => window.location.reload(),
              style: {
                padding: "12px 22px",
                border: 0,
                borderRadius: 12,
                background: "#315b82",
                color: "white",
                font: "inherit",
              },
            },
            "إعادة المحاولة",
          ),
        ),
      );
    }
    return this.props.children;
  }
}
