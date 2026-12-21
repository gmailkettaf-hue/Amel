export type AmalSession = { accessToken: string; refreshToken: string; tokenType: "Bearer"; expiresIn: number; user: { id: string; phone: string; displayName: string; roles: string[] } };
let accessToken: string | null = null;
const REFRESH_KEY = "amal.refresh.v1";
export function getRefreshToken(): string | null { try { return localStorage.getItem(REFRESH_KEY); } catch { return null; } }
export function setSession(session: AmalSession): void { accessToken = session.accessToken; try { localStorage.setItem(REFRESH_KEY, session.refreshToken); } catch { /* storage may be unavailable */ } }
export function clearSession(): void { accessToken = null; try { localStorage.removeItem(REFRESH_KEY); } catch { /* storage may be unavailable */ } }
export function hasSession(): boolean { return Boolean(accessToken || getRefreshToken()); }
const API_BASE = (import.meta as ImportMeta & { env?: { VITE_API_BASE_URL?: string } }).env?.VITE_API_BASE_URL ?? "http://localhost:8787";
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  let response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (response.status === 401 && getRefreshToken() && path !== "/api/v1/accounts/refresh") {
    const refresh = await fetch(`${API_BASE}/api/v1/accounts/refresh`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refreshToken: getRefreshToken() }) });
    if (refresh.ok) {
      const session = await refresh.json() as AmalSession;
      setSession(session);
      headers.set("Authorization", `Bearer ${session.accessToken}`);
      response = await fetch(`${API_BASE}${path}`, { ...init, headers });
    } else clearSession();
  }
  if (!response.ok) {
    let message = `تعذر إكمال الطلب (${response.status})`;
    try { const body = await response.json() as { detail?: string; title?: string }; message = body.detail ?? body.title ?? message; } catch { /* non-JSON error */ }
    throw new Error(message);
  }
  if (response.status === 204) return undefined as T;
  return await response.json() as T;
}
export async function authenticate(path: "/api/v1/accounts/login" | "/api/v1/accounts/verify-otp", body: unknown): Promise<AmalSession> {
  const session = await api<AmalSession>(path, { method: "POST", body: JSON.stringify(body) });
  setSession(session);
  return session;
}
export async function logout(): Promise<void> {
  const token = getRefreshToken();
  try { if (token) await api("/api/v1/accounts/logout", { method: "POST", body: JSON.stringify({ refreshToken: token }) }); } finally { clearSession(); }
}
