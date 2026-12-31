import { isCoreAuthHost } from "./config";

export type AmalSession = {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: { id: string; phone: string | null; displayName: string; roles: string[] };
};

export function isAmalSession(value: unknown): value is AmalSession {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const session = value as Record<string, unknown>;
  if (typeof session.accessToken !== "string" || !session.accessToken.trim()) return false;
  if (session.refreshToken !== undefined && (typeof session.refreshToken !== "string" || !session.refreshToken.trim())) return false;
  if (session.tokenType !== "Bearer") return false;
  if (typeof session.expiresIn !== "number" || !Number.isFinite(session.expiresIn) || session.expiresIn <= 0) return false;
  if (typeof session.user !== "object" || session.user === null || Array.isArray(session.user)) return false;
  const user = session.user as Record<string, unknown>;
  return typeof user.id === "string" && user.id.trim().length > 0 &&
    (typeof user.phone === "string" || user.phone === null) &&
    (user.phone === null || user.phone.trim().length > 0) &&
    typeof user.displayName === "string" && user.displayName.trim().length > 0 &&
    Array.isArray(user.roles) && user.roles.length > 0 &&
    user.roles.every(role => typeof role === "string" && role.trim().length > 0) &&
    new Set(user.roles).size === user.roles.length;
}

export function parseAmalSession(value: unknown): AmalSession {
  if (!isAmalSession(value)) throw new Error("استجابة جلسة الدخول غير صالحة. أعد تسجيل الدخول.");
  return {
    accessToken: value.accessToken,
    tokenType: value.tokenType,
    expiresIn: value.expiresIn,
    user: value.user,
  };
}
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
const CORE_GATEWAY_KEY = "amal.core-gateway.v1";
const SIGNED_OUT_KEY = "amal.signed-out.v1";

function isExplicitlySignedOut(): boolean {
  if (typeof window === "undefined") return false;
  try { return localStorage.getItem(SIGNED_OUT_KEY) === "1"; } catch { return false; }
}

function setExplicitSignOut(value: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (value) localStorage.setItem(SIGNED_OUT_KEY, "1");
    else localStorage.removeItem(SIGNED_OUT_KEY);
  } catch { /* storage may be unavailable */ }
}
const NO_REFRESH_PATHS = new Set(["/api/v1/accounts/login", "/api/v1/accounts/refresh", "/api/v1/accounts/social", "/api/v1/accounts/social/nonce", "/api/v1/accounts/firebase/session", "/api/v1/accounts/handoff/exchange"]);
export const API_BASE = "";

const API_REQUEST_TIMEOUT_MS = 20_000;

class ApiRequestTimeoutError extends Error {
  constructor() {
    super("API request timed out");
    this.name = "ApiRequestTimeoutError";
  }
}

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = API_REQUEST_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const callerSignal = init.signal;
  const abortFromCaller = () => controller.abort(callerSignal?.reason);
  if (callerSignal?.aborted) abortFromCaller();
  else callerSignal?.addEventListener("abort", abortFromCaller, { once: true });

  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const requestUrl = input instanceof Request ? input.url : input instanceof URL ? input.href : input;
    const sameOriginPath = typeof requestUrl === "string" && requestUrl.startsWith("/") && !requestUrl.startsWith("//");
    return await fetch(input, { ...init, credentials: init.credentials ?? (sameOriginPath ? "include" : "omit"), signal: controller.signal });
  } catch (error) {
    if (timedOut) throw new ApiRequestTimeoutError();
    throw error;
  } finally {
    clearTimeout(timeoutId);
    callerSignal?.removeEventListener("abort", abortFromCaller);
  }
}

async function fetchApiResponse(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = API_REQUEST_TIMEOUT_MS): Promise<Response> {
  try {
    return await fetchWithTimeout(input, init, timeoutMs);
  } catch (error) {
    if (init.signal?.aborted) throw error;
    if (error instanceof ApiRequestTimeoutError) {
      throw new Error("انتهت مهلة الاتصال بالخادم. احتفظ بمدخلاتك وأعد المحاولة.");
    }
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    throw new Error(offline
      ? "الاتصال بالإنترنت غير متاح. تحقق من الشبكة ثم أعد المحاولة."
      : "تعذر الاتصال بالخادم. تحقق من اتصالك وحاول مجدداً.");
  }
}
/** Refresh credentials are HttpOnly cookies and are never exposed to JavaScript. */
export function getRefreshToken(): null {
  try { localStorage.removeItem(REFRESH_KEY); } catch { /* storage may be unavailable */ }
  return null;
}
export function setSession(session: AmalSession): void {
  sessionVersion += 1;
  refreshInFlight = null;
  accessToken = session.accessToken;
  setExplicitSignOut(false);
  getRefreshToken();
}
export function clearSession(): void {
  sessionVersion += 1;
  accessToken = null;
  refreshInFlight = null;
  setExplicitSignOut(true);
  getRefreshToken();
  try { localStorage.removeItem(CORE_GATEWAY_KEY); } catch { /* storage may be unavailable */ }
  if (typeof window !== "undefined") window.dispatchEvent(new Event("amal:session-cleared"));
}
export function hasSession(): boolean {
  if (accessToken) return true;
  if (typeof window === "undefined" || isExplicitlySignedOut()) return false;
  if (isCoreAuthHost()) return true;
  try { return localStorage.getItem(CORE_GATEWAY_KEY) === "1"; } catch { return false; }
}
function createRequestId(): string { return globalThis.crypto?.randomUUID?.() ?? createIdempotencyKey(); }

export async function restoreSession(): Promise<AmalSession | null> {
  if (typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const handoffCode = params.get("amal_handoff") ?? fragment.get("amal_handoff");
    if (handoffCode) {
      params.delete("amal_handoff");
      const returnHash = fragment.get("returnHash") ?? "";
      const query = params.toString();
      window.history.replaceState({}, "", `${window.location.pathname}${query ? `?${query}` : ""}${returnHash}`);
      const response = await fetchApiResponse(`${API_BASE}/api/v1/accounts/handoff/exchange`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json", "X-Request-Id": createRequestId() },
        body: JSON.stringify({ code: handoffCode }),
        credentials: "include",
      });
      if (!response.ok) throw new Error("انتهت صلاحية رابط الدخول. أعد تسجيل الدخول من بوابة أمال.");
      const session = parseAmalSession(await response.json());
      setSession(session);
      try { localStorage.setItem(CORE_GATEWAY_KEY, "1"); } catch { /* storage may be unavailable */ }
      return session;
    }
  }
  if (isExplicitlySignedOut()) return null;
  const gatewaySession = isCoreAuthHost() || (() => {
    try { return localStorage.getItem(CORE_GATEWAY_KEY) === "1"; } catch { return false; }
  })();
  if (!gatewaySession) {
    if (accessToken) clearSession();
    else getRefreshToken();
    return null;
  }
  if (!refreshInFlight) {
    const requestVersion = sessionVersion;
    const request = fetchApiResponse(`${API_BASE}/api/v1/accounts/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json", "X-Request-Id": createRequestId() },
      credentials: "include",
    })
      .catch(error => {
        const timedOut = error instanceof Error && error.message.includes("انتهت مهلة الاتصال بالخادم");
        throw new Error(timedOut
          ? "انتهت مهلة تجديد الجلسة. تحقق من الاتصال ثم أعد المحاولة."
          : "تعذر الاتصال بخدمة تجديد الجلسة. تحقق من الاتصال ثم أعد المحاولة.");
      })
      .then(async response => {
        if (!response.ok) {
          if ((response.status === 401 || response.status === 403) && sessionVersion === requestVersion) clearSession();
          throw new Error(response.status === 401 || response.status === 403
            ? "انتهت الجلسة، يرجى تسجيل الدخول مجدداً"
            : response.status >= 500
              ? "خدمة تسجيل الدخول غير متاحة مؤقتاً. ستبقى جلستك محفوظة؛ أعد المحاولة."
              : "تعذر تجديد الجلسة. أعد المحاولة.");
        }
        const session = parseAmalSession(await response.json());
        if (sessionVersion !== requestVersion) return null;
        setSession(session);
        return session;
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
  if (!headers.has("X-Request-Id")) headers.set("X-Request-Id", createRequestId());
  const method = (init.method ?? "GET").toUpperCase();
  const requestTimeoutMs = method === "POST" && path.endsWith("/api/v1/reels/uploads") ? 300_000 : API_REQUEST_TIMEOUT_MS;
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method) && !headers.has("Idempotency-Key")) {
    headers.set("Idempotency-Key", createIdempotencyKey());
  }
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  let response: Response = await fetchApiResponse(
    /^https?:\/\//i.test(path) ? path : `${API_BASE}${path}`,
    { ...init, headers },
    requestTimeoutMs,
  );
  if (response.status === 401 && requestVersion === sessionVersion && hasSession() && !NO_REFRESH_PATHS.has(path)) {
    const session = await restoreSession();
      if (session && accessToken === session.accessToken) {
        expectedSessionVersion = sessionVersion;
        headers.set("Authorization", `Bearer ${session.accessToken}`);
        response = await fetchApiResponse(/^https?:\/\//i.test(path) ? path : `${API_BASE}${path}`, { ...init, headers }, requestTimeoutMs);
      }
  }
  if (sessionVersion !== expectedSessionVersion) {
    throw new StaleSessionRequestError();
  }
  if (!response.ok) {
    let message = response.status === 401
      ? "انتهت الجلسة. سجّل الدخول مجدداً ثم أعد المحاولة."
      : response.status === 403
        ? "لا تملك الصلاحية اللازمة لتنفيذ هذا الإجراء."
        : response.status === 429
          ? "تجاوزت الخدمة الحد المؤقت للطلبات. انتظر قليلاً ثم أعد المحاولة."
          : response.status >= 500
            ? "الخادم غير متاح مؤقتاً. احتفظ بمدخلاتك وأعد المحاولة بعد قليل."
            : `تعذر إكمال الطلب (${response.status})`;
    if (response.status !== 401 && response.status !== 403 && response.status < 500) {
      try {
        const body: unknown = await response.json();
        if (typeof body === "object" && body !== null && !Array.isArray(body)) {
          const details = body as Record<string, unknown>;
          const serverMessage = [details.detail, details.title, details.message]
            .find((value): value is string => typeof value === "string" && value.trim().length > 0);
          if (serverMessage) message = serverMessage;
        }
      } catch { /* non-JSON error */ }
    }
    if (sessionVersion !== expectedSessionVersion) throw new StaleSessionRequestError();
    throw new Error(message);
  }
  if (response.status === 204) return undefined as T;
  const result = await response.json() as T;
  if (sessionVersion !== expectedSessionVersion) throw new StaleSessionRequestError();
  return result;
}

/** Uploads a binary body with native browser progress events while reusing AMAL session credentials. */
export async function uploadApiWithProgress<T>(
  path: string,
  body: Blob,
  onProgress: (percent: number) => void,
): Promise<T> {
  const requestVersion = sessionVersion;
  let expectedSessionVersion = requestVersion;
  const send = (token: string | null) => new Promise<{ status: number; text: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", path.startsWith("/") ? path : `${API_BASE}/${path}`);
    xhr.withCredentials = true;
    xhr.timeout = 300_000;
    xhr.setRequestHeader("Accept", "application/json");
    xhr.setRequestHeader("Content-Type", body.type || "application/octet-stream");
    xhr.setRequestHeader("X-Request-Id", createRequestId());
    xhr.setRequestHeader("Idempotency-Key", createIdempotencyKey());
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.addEventListener("progress", event => {
      if (event.lengthComputable && event.total > 0) onProgress(Math.min(100, Math.round(event.loaded / event.total * 100)));
    });
    xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText });
    xhr.onerror = () => reject(new Error(typeof navigator !== "undefined" && !navigator.onLine
      ? "الاتصال بالإنترنت غير متاح. تحقق من الشبكة ثم أعد المحاولة."
      : "تعذر الاتصال بالخادم. تحقق من اتصالك وحاول مجدداً."));
    xhr.ontimeout = () => reject(new Error("انتهت مهلة رفع الفيديو. احتفظ بالملف وحاول مجدداً."));
    xhr.onabort = () => reject(new Error("تم إلغاء رفع الفيديو."));
    xhr.send(body);
  });
  let response = await send(accessToken);
  if (response.status === 401 && requestVersion === sessionVersion && hasSession()) {
    const session = await restoreSession();
    if (session) { expectedSessionVersion = sessionVersion; response = await send(session.accessToken); }
  }
  if (sessionVersion !== expectedSessionVersion && response.status !== 401) throw new StaleSessionRequestError();
  let payload: unknown = null;
  try { payload = response.text ? JSON.parse(response.text) : null; } catch { /* handled as HTTP error below */ }
  if (response.status < 200 || response.status >= 300) {
    const details = typeof payload === "object" && payload !== null ? payload as Record<string, unknown> : {};
    const serverMessage = [details.detail, details.title, details.message]
      .find((value): value is string => typeof value === "string" && value.trim().length > 0);
    throw new Error(serverMessage ?? (response.status === 401
      ? "انتهت الجلسة. سجّل الدخول مجدداً ثم أعد المحاولة."
      : response.status === 403 ? "لا تملك الصلاحية اللازمة لتنفيذ هذا الإجراء."
      : response.status === 429 ? "تجاوزت الخدمة الحد المؤقت للطلبات. انتظر قليلاً ثم أعد المحاولة."
      : response.status >= 500 ? "الخادم غير متاح مؤقتاً. احتفظ بمدخلاتك وأعد المحاولة بعد قليل."
      : `تعذر إكمال الطلب (${response.status})`));
  }
  if (sessionVersion !== expectedSessionVersion) throw new StaleSessionRequestError();
  onProgress(100);
  return payload as T;
}


/** Downloads a private media response with the same bearer-session handling as api(). */
export async function downloadApiBlob(path: string): Promise<Blob> {
  const requestVersion = sessionVersion;
  let expectedSessionVersion = requestVersion;
  const send = (token: string | null) => new Promise<{status:number;body:Blob}>((resolve,reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", path);
    xhr.withCredentials = true;
    xhr.responseType = "blob";
    xhr.timeout = 300_000;
    xhr.setRequestHeader("Accept", "video/mp4, application/json");
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.onload = () => resolve({status:xhr.status,body:xhr.response as Blob});
    xhr.onerror = () => reject(new Error("تعذر الاتصال بالخادم."));
    xhr.ontimeout = () => reject(new Error("انتهت مهلة تحميل معاينة الفيديو."));
    xhr.send();
  });
  let result = await send(accessToken);
  if (result.status === 401 && requestVersion === sessionVersion && hasSession()) {
    const session = await restoreSession();
    if (session) { expectedSessionVersion = sessionVersion; result = await send(session.accessToken); }
  }
  if (sessionVersion !== expectedSessionVersion) throw new StaleSessionRequestError();
  if (result.status < 200 || result.status >= 300) {
    let message = result.status >= 500 ? "خدمة معاينة الفيديو غير متاحة." : "تعذر تحميل معاينة الفيديو.";
    try {
      const payload = JSON.parse(await result.body.text()) as Record<string,unknown>;
      const serverMessage = [payload.detail,payload.title,payload.message].find((value):value is string=>typeof value==="string"&&value.trim().length>0);
      if(serverMessage) message=serverMessage;
    } catch { /* response may not be JSON */ }
    throw new Error(message);
  }
  return result.body;
}

export async function authenticate(path: "/api/v1/accounts/social", body: unknown): Promise<AmalSession> {
  const payload = await api<unknown>(path, { method: "POST", body: JSON.stringify(body) });
  const session = parseAmalSession(payload);
  setSession(session);
  return session;
}
export async function logout(): Promise<void> {
  const hadSession = hasSession();
  clearSession();
  if (!hadSession) return;
  try {
    await fetchApiResponse(`${API_BASE}/api/v1/accounts/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Request-Id": createRequestId() },
      credentials: "include",
    });
  } catch (error) {
    // Local credentials are already cleared; report only the error class, never request data or tokens.
    console.warn("AMAL remote sign-out could not be confirmed:", error instanceof Error ? error.name : "UnknownError");
  }
}


/** Prevents an uncaught React render error from leaving an app as a blank screen. */
