import React from "react";
export type AmalSession = { accessToken: string; refreshToken: string; tokenType: "Bearer"; expiresIn: number; user: { id: string; phone: string | null; displayName: string; roles: string[] } };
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
const NO_REFRESH_PATHS = new Set(["/api/v1/accounts/login", "/api/v1/accounts/refresh", "/api/v1/accounts/social", "/api/v1/accounts/social/nonce", "/api/v1/accounts/firebase/session", "/api/v1/accounts/handoff/exchange"]);
const configuredApiBase = (import.meta as ImportMeta & { env?: { VITE_API_BASE_URL?: string } }).env?.VITE_API_BASE_URL?.trim();
const API_BASE = configuredApiBase ? configuredApiBase.replace(/\/+$/, "") : "";

const API_REQUEST_TIMEOUT_MS = 20_000;

class ApiRequestTimeoutError extends Error {
  constructor() {
    super("API request timed out");
    this.name = "ApiRequestTimeoutError";
  }
}

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const callerSignal = init.signal;
  const abortFromCaller = () => controller.abort(callerSignal?.reason);
  if (callerSignal?.aborted) abortFromCaller();
  else callerSignal?.addEventListener("abort", abortFromCaller, { once: true });

  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, API_REQUEST_TIMEOUT_MS);

  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (timedOut) throw new ApiRequestTimeoutError();
    throw error;
  } finally {
    clearTimeout(timeoutId);
    callerSignal?.removeEventListener("abort", abortFromCaller);
  }
}

async function fetchApiResponse(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetchWithTimeout(input, init);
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
export function getRefreshToken(): string | null { try { return localStorage.getItem(REFRESH_KEY); } catch { return null; } }
export function setSession(session: AmalSession): void { sessionVersion += 1; refreshInFlight = null; accessToken = session.accessToken; try { localStorage.setItem(REFRESH_KEY, session.refreshToken); } catch { /* storage may be unavailable */ } }
export function clearSession(): void { sessionVersion += 1; accessToken = null; refreshInFlight = null; try { localStorage.removeItem(REFRESH_KEY); localStorage.removeItem(CORE_GATEWAY_KEY); } catch { /* storage may be unavailable */ } if (typeof window !== "undefined") window.dispatchEvent(new Event("amal:session-cleared")); }
export function hasSession(): boolean { return Boolean(accessToken || getRefreshToken()); }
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
      });
      if (!response.ok) throw new Error("انتهت صلاحية رابط الدخول. أعد تسجيل الدخول من بوابة أمال.");
      const session = await response.json() as AmalSession;
      setSession(session);
      try { localStorage.setItem(CORE_GATEWAY_KEY, "1"); } catch { /* storage may be unavailable */ }
      return session;
    }
  }
  const token = getRefreshToken();
  if (token && !isCoreAuthHost()) {
    let gatewaySession = false;
    try { gatewaySession = localStorage.getItem(CORE_GATEWAY_KEY) === "1"; } catch { /* storage may be unavailable */ }
    if (!gatewaySession) {
      clearSession();
      redirectToCoreAuth();
      return null;
    }
  }
  if (!token) return null;
  if (!refreshInFlight) {
    const requestVersion = sessionVersion;
    const request = fetchApiResponse(`${API_BASE}/api/v1/accounts/refresh`, { method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json", "X-Request-Id": createRequestId() }, body: JSON.stringify({ refreshToken: token }) })
      .catch(error => {
        const timedOut = error instanceof Error && error.message.includes("انتهت مهلة الاتصال بالخادم");
        throw new Error(timedOut
          ? "انتهت مهلة تجديد الجلسة. تحقق من الاتصال ثم أعد المحاولة."
          : "تعذر الاتصال بخدمة تجديد الجلسة. تحقق من الاتصال ثم أعد المحاولة.");
      })
      .then(async response => {
        if (!response.ok) {
          if ((response.status === 401 || response.status === 403) &&
              sessionVersion === requestVersion && getRefreshToken() === token) clearSession();
          throw new Error(response.status === 401 || response.status === 403
            ? "انتهت الجلسة، يرجى تسجيل الدخول مجدداً"
            : response.status >= 500
              ? "خدمة تسجيل الدخول غير متاحة مؤقتاً. ستبقى جلستك محفوظة؛ أعد المحاولة."
              : "تعذر تجديد الجلسة. أعد المحاولة.");
        }
        const session = await response.json() as AmalSession;
        if (sessionVersion !== requestVersion || getRefreshToken() !== token) return null;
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
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method) && !headers.has("Idempotency-Key")) {
    headers.set("Idempotency-Key", createIdempotencyKey());
  }
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  let response: Response = await fetchApiResponse(
    /^https?:\/\//i.test(path) ? path : `${API_BASE}${path}`,
    { ...init, headers },
  );
  if (response.status === 401 && requestVersion === sessionVersion && getRefreshToken() && !NO_REFRESH_PATHS.has(path)) {
    const session = await restoreSession();
      if (session && getRefreshToken() === session.refreshToken && accessToken === session.accessToken) {
        expectedSessionVersion = sessionVersion;
        headers.set("Authorization", `Bearer ${session.accessToken}`);
        response = await fetchApiResponse(/^https?:\/\//i.test(path) ? path : `${API_BASE}${path}`, { ...init, headers });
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
      try { const body = await response.json() as { detail?: string; title?: string; message?: string }; message = body.detail ?? body.title ?? body.message ?? message; } catch { /* non-JSON error */ }
    }
    if (sessionVersion !== expectedSessionVersion) throw new StaleSessionRequestError();
    throw new Error(message);
  }
  if (response.status === 204) return undefined as T;
  const result = await response.json() as T;
  if (sessionVersion !== expectedSessionVersion) throw new StaleSessionRequestError();
  return result;
}
export async function authenticate(path: "/api/v1/accounts/social", body: unknown): Promise<AmalSession> {
  const session = await api<AmalSession>(path, { method: "POST", body: JSON.stringify(body) });
  setSession(session);
  return session;
}
export async function logout(): Promise<void> {
  const token = getRefreshToken();
  clearSession();
  if (token) {
    try {
      await fetchApiResponse(`${API_BASE}/api/v1/accounts/logout`, { method: "POST", headers: { "Content-Type": "application/json", "X-Request-Id": createRequestId() }, body: JSON.stringify({ refreshToken: token }) });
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


type SocialRole = "customer" | "artisan";
type SocialProvider = "google" | "facebook";
type GoogleIdentityCredential = { credential: string };
type FacebookLoginResponse = { authResponse?: { accessToken?: string } };
type GoogleIdentityApi = {
  accounts: { id: {
    initialize(options: { client_id: string; nonce: string; callback: (response: GoogleIdentityCredential) => void }): void;
    renderButton(element: HTMLElement, options: { theme: string; size: string; width: number; text: string }): void;
  } };
};
type FacebookSdk = {
  init(options: { appId: string; cookie: boolean; xfbml: boolean; version: string }): void;
  login(callback: (response: FacebookLoginResponse) => void, options: { scope: string }): void;
};
declare global {
  interface Window {
    google?: GoogleIdentityApi;
    FB?: FacebookSdk;
    fbAsyncInit?: () => void;
  }
}

const socialEnv = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {};
const CORE_APP_URL = socialEnv.VITE_CORE_APP_URL?.trim() || ((import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV === true ? "http://localhost:5173/" : "https://amal-core.pages.dev/");
function isCoreAuthHost(): boolean {
  if (typeof window === "undefined") return false;
  try { return window.location.origin === new URL(CORE_APP_URL).origin; } catch { return false; }
}
function redirectToCoreAuth(): void {
  if (typeof window === "undefined") return;
  const destination = new URL(CORE_APP_URL);
  destination.searchParams.set("returnTo", window.location.href);
  window.location.assign(destination.toString());
}
const GOOGLE_WEB_CLIENT_ID = socialEnv.VITE_GOOGLE_CLIENT_ID?.trim() ?? "";
const FACEBOOK_WEB_APP_ID = socialEnv.VITE_FACEBOOK_APP_ID?.trim() ?? "";

function loadExternalScript(id: string, src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.getElementById(id) as HTMLScriptElement | null;
    if (existing?.dataset.loaded === "true") { resolve(); return; }
    const script = existing ?? document.createElement("script");
    if (!existing) {
      script.id = id;
      script.src = src;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", () => { script.dataset.loaded = "true"; resolve(); }, { once: true });
    script.addEventListener("error", () => reject(new Error("تعذر تحميل خدمة تسجيل الدخول الخارجية.")), { once: true });
    if (existing && ((id.includes("google") && window.google) || (id.includes("facebook") && window.FB))) resolve();
  });
}

export function SocialAuthButtons(props: {
  roles: SocialRole[];
  providers?: SocialProvider[];
  disabled?: boolean;
  onAuthenticated: (session: AmalSession) => void;
}) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [facebookReady, setFacebookReady] = React.useState(false);
  const googleButton = React.useRef<HTMLDivElement>(null);
  const facebookNonce = React.useRef("");
  const mounted = React.useRef(true);
  const onAuthenticated = React.useRef(props.onAuthenticated);
  const rolesKey = props.roles.join(",");
  const providersKey = (props.providers ?? ["google", "facebook"]).join(",");
  const providers = providersKey.split(",") as SocialProvider[];

  React.useEffect(() => { onAuthenticated.current = props.onAuthenticated; }, [props.onAuthenticated]);
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  React.useEffect(() => {
    let active = true;
    if (!isCoreAuthHost() || !providers.includes("google") || !GOOGLE_WEB_CLIENT_ID || !googleButton.current) return () => { active = false; };
    const configureGoogle = async () => {
      await loadExternalScript("amal-google-identity", "https://accounts.google.com/gsi/client");
      const challenge = await api<{ nonce: string }>("/api/v1/accounts/social/nonce", {
        method: "POST", body: JSON.stringify({ provider: "google" }),
      });
      if (!active || !window.google || !googleButton.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_WEB_CLIENT_ID,
        nonce: challenge.nonce,
        callback: response => {
          if (!active) return;
          setBusy(true); setError("");
          void authenticate("/api/v1/accounts/social", {
            provider: "google", credential: response.credential, nonce: challenge.nonce,
            roles: rolesKey.split(",") as SocialRole[],
          }).then(session => {
            onAuthenticated.current(session);
          }).catch(reason => {
            if (!active) return;
            setError(reason instanceof Error ? reason.message : "تعذر تسجيل الدخول عبر Google");
            void configureGoogle().catch(refreshError => {
              if (active) setError(refreshError instanceof Error ? refreshError.message : "تعذر تجديد تحدي Google");
            });
          }).finally(() => { if (active) setBusy(false); });
        },
      });
      googleButton.current.replaceChildren();
      window.google.accounts.id.renderButton(googleButton.current, {
        theme: "outline", size: "large", width: 320, text: "continue_with",
      });
    };
    void configureGoogle().catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : "تعذر تجهيز Google");
    });
    return () => { active = false; };
  }, [rolesKey, providersKey]);

  React.useEffect(() => {
    let active = true;
    if (!isCoreAuthHost() || !providers.includes("facebook") || !FACEBOOK_WEB_APP_ID) return () => { active = false; };
    void (async () => {
      try {
        await loadExternalScript("amal-facebook-sdk", "https://connect.facebook.net/en_US/sdk.js");
        if (!window.FB) throw new Error("تعذر تهيئة Facebook SDK");
        window.FB.init({ appId: FACEBOOK_WEB_APP_ID, cookie: true, xfbml: false, version: "v27.0" });
        const challenge = await api<{ nonce: string }>("/api/v1/accounts/social/nonce", {
          method: "POST", body: JSON.stringify({ provider: "facebook" }),
        });
        if (active) { facebookNonce.current = challenge.nonce; setFacebookReady(true); }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "تعذر تجهيز Facebook");
      }
    })();
    return () => { active = false; };
  }, [rolesKey, providersKey]);

  function signInWithFacebook() {
    if (props.disabled || busy) return;
    if (!window.FB || !facebookNonce.current) {
      setError("Facebook قيد التجهيز. حاول بعد لحظات.");
      return;
    }
    const nonce = facebookNonce.current;
    facebookNonce.current = "";
    setFacebookReady(false);
    setBusy(true); setError("");
    try {
      window.FB.login(response => {
        const credential = response.authResponse?.accessToken;
        if (!credential) {
          facebookNonce.current = nonce;
          if (mounted.current) { setFacebookReady(true); setBusy(false); }
          return;
        }
        void authenticate("/api/v1/accounts/social", {
          provider: "facebook", credential, nonce,
          roles: rolesKey.split(",") as SocialRole[],
        }).then(session => onAuthenticated.current(session)).catch(reason => {
          if (mounted.current) setError(reason instanceof Error ? reason.message : "تعذر تسجيل الدخول عبر Facebook");
        }).finally(async () => {
          if (!mounted.current) return;
          setBusy(false);
          try {
            const challenge = await api<{ nonce: string }>("/api/v1/accounts/social/nonce", {
              method: "POST", body: JSON.stringify({ provider: "facebook" }),
            });
            if (mounted.current) { facebookNonce.current = challenge.nonce; setFacebookReady(true); }
          } catch (reason) {
            if (mounted.current) setError(reason instanceof Error ? reason.message : "تعذر تجديد تحدي Facebook");
          }
        });
      }, { scope: "email" });
    } catch (reason) {
      facebookNonce.current = nonce;
      setFacebookReady(true); setBusy(false);
      setError(reason instanceof Error ? reason.message : "تعذر فتح نافذة Facebook");
    }
  }

  if (!isCoreAuthHost()) return React.createElement("section", { className: "social-auth", "aria-label": "بوابة الدخول الرئيسية" },
    React.createElement("p", { className: "muted" }, "تسجيل الدخول يتم من بوابة أمال الرئيسية."),
    React.createElement("button", { type: "button", className: "primary", disabled: props.disabled, onClick: redirectToCoreAuth }, "المتابعة إلى بوابة أمال"),
  );
  return React.createElement("section", { className: "social-auth", "aria-label": "تسجيل الدخول" },
    providers.includes("google") ? (GOOGLE_WEB_CLIENT_ID ? React.createElement("div", { ref: googleButton, className: "social-google-button" }) :
      React.createElement("p", { className: "muted google-setup-note" }, "Google غير مهيأ بعد: أضف VITE_GOOGLE_CLIENT_ID لإعدادات بناء الواجهة.")) : null,
    providers.includes("facebook") ? (FACEBOOK_WEB_APP_ID ? React.createElement("button", {
      type: "button", className: "primary social-facebook-button",
      disabled: busy || props.disabled || !facebookReady,
      onClick: signInWithFacebook,
    }, facebookReady ? "المتابعة باستخدام Facebook" : "جارٍ تجهيز Facebook…") :
      React.createElement("p", { className: "muted facebook-setup-note" }, "Facebook غير مهيأ بعد: أضف VITE_FACEBOOK_APP_ID لإعدادات بناء الواجهة.")) : null,
    error ? React.createElement("p", { className: "error", role: "alert" }, error) : null,
    busy ? React.createElement("p", { className: "muted", role: "status" }, "جارٍ تسجيل الدخول…") : null,
  );
}

export { SupportCenter } from "./SupportCenter";


const FIREBASE_API_KEY = socialEnv.VITE_FIREBASE_API_KEY?.trim() ?? "";

async function fetchAuthWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), 20_000);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch {
    if (controller.signal.aborted) {
      throw new Error("انتهت مهلة الاتصال بخدمة تسجيل الدخول. تحقق من الاتصال ثم أعد المحاولة.");
    }
    throw new Error("تعذر الاتصال بخدمة تسجيل الدخول. تحقق من الاتصال وحاول مجدداً.");
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}

export function EmailPasswordLogin(props: {
  roles: SocialRole[];
  disabled?: boolean;
  onAuthenticated: (session: AmalSession) => void;
}) {
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
  const [mode, setMode] = React.useState<"login" | "register" | "reset">("login");
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [error, setError] = React.useState("");
  const onAuthenticated = React.useRef(props.onAuthenticated);
  React.useEffect(() => { onAuthenticated.current = props.onAuthenticated; }, [props.onAuthenticated]);

  async function firebaseRequest(endpoint: string, body: Record<string, unknown>) {
    if (!FIREBASE_API_KEY) throw new Error("Firebase غير مهيأ في إعدادات بناء الواجهة (VITE_FIREBASE_API_KEY).");
    const response = await fetchAuthWithTimeout(`https://identitytoolkit.googleapis.com/v1/${endpoint}?key=${encodeURIComponent(FIREBASE_API_KEY)}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const result = await response.json() as { idToken?: string; email?: string; localId?: string; error?: { message?: string } };
    if (!response.ok) {
      const code = result.error?.message ?? "";
      const messages: Record<string, string> = {
        EMAIL_EXISTS: "هذا البريد مسجل مسبقاً.",
        INVALID_LOGIN_CREDENTIALS: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
        USER_DISABLED: "هذا الحساب معطل.",
        WEAK_PASSWORD: "كلمة المرور ضعيفة؛ استخدم 8 أحرف على الأقل.",
        TOO_MANY_ATTEMPTS_TRY_LATER: "محاولات كثيرة. حاول لاحقاً.",
        INVALID_EMAIL: "صيغة البريد الإلكتروني غير صحيحة.",
      };
      throw new Error(messages[code] ?? "تعذر إكمال طلب المصادقة. تحقق من البيانات وحاول مجدداً.");
    }
    return result;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || props.disabled) return;
    setBusy(true); setError(""); setMessage("");
    const normalizedEmail = email.trim().toLowerCase();
    try {
      if (mode === "reset") {
        await firebaseRequest("accounts:sendOobCode", { requestType: "PASSWORD_RESET", email: normalizedEmail });
        setMessage("أرسلنا رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.");
        return;
      }
      if (mode === "register") {
        const created = await firebaseRequest("accounts:signUp", {
          email: normalizedEmail, password, returnSecureToken: true,
        });
        const profile = await firebaseRequest("accounts:update", {
          idToken: created.idToken, displayName: displayName.trim(), returnSecureToken: true,
        });
        await firebaseRequest("accounts:sendOobCode", {
          requestType: "VERIFY_EMAIL", idToken: profile.idToken ?? created.idToken,
        });
        setMessage("تم إنشاء الحساب. تحقق من بريدك الإلكتروني عبر رابط التفعيل، ثم سجّل الدخول.");
        setMode("login");
        setPassword("");
        return;
      }
      const signedIn = await firebaseRequest("accounts:signInWithPassword", {
        email: normalizedEmail, password, returnSecureToken: true,
      });
      if (!signedIn.idToken) throw new Error("لم تُرجع Firebase رمز هوية صالحاً.");
      const accountInfo = await firebaseRequest("accounts:lookup", { idToken: signedIn.idToken });
      const userInfo = (accountInfo as unknown as { users?: Array<{ emailVerified?: boolean }> }).users?.[0];
      if (!userInfo?.emailVerified) {
        await firebaseRequest("accounts:sendOobCode", { requestType: "VERIFY_EMAIL", idToken: signedIn.idToken });
        throw new Error("يجب تأكيد بريدك الإلكتروني أولاً. أرسلنا رابط التحقق مجدداً.");
      }
      const response = await fetchAuthWithTimeout(`${API_BASE}/api/v1/accounts/firebase/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ idToken: signedIn.idToken }),
      });
      const session = await response.json() as AmalSession & { message?: string };
      if (!response.ok) throw new Error(session.message ?? "تعذر ربط حساب Firebase بمنصة أمال.");
      if (!props.roles.every(role => session.user.roles.includes(role))) {
        throw new Error("هذا الحساب لا يملك صلاحية الدخول إلى هذه المساحة. يحدد المسؤول الأدوار.");
      }
      setSession(session);
      onAuthenticated.current(session);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر إكمال عملية المصادقة.");
    } finally {
      setBusy(false);
    }
  }

  if (!isCoreAuthHost()) return React.createElement("section", { className: "email-password-auth", "aria-label": "بوابة الدخول الرئيسية" },
    React.createElement("p", { className: "muted" }, "إنشاء الحساب وتسجيل الدخول يتمان من بوابة أمال الرئيسية."),
    React.createElement("button", { type: "button", className: "primary", disabled: props.disabled, onClick: redirectToCoreAuth }, "المتابعة إلى بوابة أمال"),
  );
  return React.createElement("section", { className: "email-password-auth", "aria-label": "المصادقة بالبريد الإلكتروني", "aria-busy": busy },
    React.createElement("form", { onSubmit: submit },
      mode === "register" ? React.createElement("label", null, "الاسم الظاهر",
        React.createElement("input", { type: "text", value: displayName, maxLength: 120, required: true, onChange: (event: React.ChangeEvent<HTMLInputElement>) => setDisplayName(event.target.value), disabled: busy || props.disabled }),
      ) : null,
      React.createElement("label", null, "البريد الإلكتروني",
        React.createElement("input", { type: "email", name: "email", autoComplete: "username", required: true, maxLength: 254, value: email, onChange: (event: React.ChangeEvent<HTMLInputElement>) => setEmail(event.target.value), placeholder: "name@example.com", disabled: busy || props.disabled }),
      ),
      mode !== "reset" ? React.createElement("label", null, "كلمة المرور",
        React.createElement("input", { type: "password", name: "password", autoComplete: mode === "register" ? "new-password" : "current-password", required: true, minLength: 8, maxLength: 128, value: password, onChange: (event: React.ChangeEvent<HTMLInputElement>) => setPassword(event.target.value), placeholder: "أدخل كلمة المرور", disabled: busy || props.disabled }),
      ) : null,
      React.createElement("button", { type: "submit", className: "primary", disabled: busy || props.disabled || !email.trim() || (mode !== "reset" && !password) },
        busy ? "جارٍ التنفيذ…" : mode === "register" ? "إنشاء حساب جديد" : mode === "reset" ? "إرسال رابط الاستعادة" : "تسجيل الدخول بالبريد الإلكتروني"),
    ),
    React.createElement("div", { className: "auth-mode-actions" },
      mode !== "login" ? React.createElement("button", { type: "button", disabled: busy, onClick: () => { setMode("login"); setError(""); setMessage(""); } }, "العودة لتسجيل الدخول") : null,
      mode === "login" ? React.createElement(React.Fragment, null,
        React.createElement("button", { type: "button", disabled: busy, onClick: () => { setMode("register"); setError(""); setMessage(""); } }, "إنشاء حساب جديد"),
        React.createElement("button", { type: "button", disabled: busy, onClick: () => { setMode("reset"); setError(""); setMessage(""); } }, "نسيت كلمة المرور؟"),
      ) : null,
    ),
    message ? React.createElement("p", { className: "success", role: "status" }, message) : null,
    busy ? React.createElement("p", { className: "muted", role: "status" }, "جارٍ الاتصال بخدمة المصادقة…") : null,
    error ? React.createElement("p", { className: "error", role: "alert" }, error) : null,
  );
}

export type AmalAppId = "core" | "customer" | "artisan" | "organization" | "reels" | "community" | "advertising" | "admin";
type AmalAppNavigationProps = {
  currentApp: AmalAppId;
  roles: string[];
  onNavigate?: (url: string) => void | Promise<void>;
};

const workspaceUrl = (path: string): string => new URL(path, CORE_APP_URL).toString();
const configuredAppUrl = (path: string): string => workspaceUrl(path);
const AMAL_APP_DESTINATIONS: Array<{ id: AmalAppId; title: string; href: string | null; icon: string; role?: string }> = [
  { id: "core", title: "الرئيسية", href: socialEnv.VITE_CORE_APP_URL?.trim() || CORE_APP_URL, icon: "⌂" },
  { id: "customer", title: "الزبائن", href: configuredAppUrl("customer/"), icon: "⌕", role: "customer" },
  { id: "artisan", title: "الحرفي", href: configuredAppUrl("artisan/"), icon: "⌑", role: "artisan" },
  { id: "organization", title: "المؤسسات", href: configuredAppUrl("organization/"), icon: "▦" },
  { id: "reels", title: "Reels", href: configuredAppUrl("reels/"), icon: "▶" },
  { id: "community", title: "المنشورات", href: configuredAppUrl("community/"), icon: "▤" },
  { id: "advertising", title: "الإعلانات", href: configuredAppUrl("advertising/"), icon: "◈" },
  { id: "admin", title: "الإدارة", href: configuredAppUrl("admin/"), icon: "⚙", role: "admin" },
];

export async function navigateToAmalApp(targetUrl: string): Promise<void> {
  const result = await api<{ code: string }>("/api/v1/accounts/handoff", {
    method: "POST",
    body: JSON.stringify({ targetUrl }),
  });
  const destination = new URL(targetUrl, window.location.href);
  const originalHash = destination.hash;
  const fragment = new URLSearchParams();
  fragment.set("amal_handoff", result.code);
  if (originalHash) fragment.set("returnHash", originalHash);
  destination.hash = fragment.toString();
  window.location.assign(destination.toString());
}

export function AmalBrandMark(props: { size?: number; className?: string } = {}): React.ReactElement {
  const size = props.size ?? 24;
  return React.createElement("svg", {
    viewBox: "0 0 64 64",
    width: size,
    height: size,
    className: props.className,
    fill: "none",
    xmlns: "http://www.w3.org/2000/svg",
    "aria-hidden": true,
    focusable: false,
  },
    React.createElement("circle", { cx: 17, cy: 32, r: 10, stroke: "currentColor", strokeWidth: 6 }),
    React.createElement("path", {
      d: "M27 32H55M44 32V42M52 32V38",
      stroke: "currentColor",
      strokeWidth: 6,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    }),
  );
}

const AMAL_NAV_STYLES = `
:root{--amal-plum-950:#30203D;--amal-plum-800:#59416A;--amal-mauve:#C4A5A0;--amal-rose-paper:#F5F0F2;--amal-charcoal:#29232D;--amal-surface:#FFFCFE;--amal-muted:#766D78;--amal-line:#E8DFE8;--amal-accent-soft:#F0E5E8}\nbody{color:#29232D;background:#F5F0F2}\n.topbar{background:#30203D!important;border-color:#59416A!important;color:#FFFCFE}\n.topbar .brand,.topbar nav a,.topbar .dashboard-nav a,.topbar-actions a{color:#FFFCFE!important}\n.topbar .brand span{color:#C4A5A0!important}\n.topbar .ghost{border-color:#806A89;background:#59416A;color:#FFFCFE}\n.primary,.primary-button{background:#59416A;border-color:#59416A}\n.primary:hover,.primary-button:hover{background:#30203D}\n.panel,.account-card,.artisan-card,.request-panel,.request-card,.metric-card{border-color:#E8DFE8}\n.amal-global-nav{position:sticky;top:0;z-index:60;display:flex;align-items:center;justify-content:center;gap:5px;min-height:54px;padding:7px 12px;background:#30203D;color:#FFFCFE;border-bottom:1px solid #59416A;box-shadow:0 7px 20px rgba(48,32,61,.12);font-family:inherit}
.amal-global-nav a{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:38px;padding:7px 13px;border:1px solid transparent;border-radius:999px;color:#E9DFEA;text-decoration:none;font-size:12px;white-space:nowrap;transition:background .15s ease,border-color .15s ease}
.amal-global-nav a:hover,.amal-global-nav a:focus-visible{background:#59416A;border-color:#806A89;outline-offset:2px}
.amal-global-nav a[aria-current=page]{background:#C4A5A0;color:#30203D;font-weight:700}\n.amal-global-nav a[aria-disabled=true]{opacity:.58;cursor:not-allowed;border-color:#59416A;background:#29232D}\n.amal-global-nav a[aria-disabled=true]:hover{background:#29232D;border-color:#59416A}
.amal-global-nav-icon{font-size:15px;line-height:1}
.amal-global-nav-status{position:fixed;z-index:60;inset-inline:12px;bottom:72px;margin:0 auto;width:fit-content;max-width:calc(100vw - 24px);padding:8px 12px;border-radius:10px;background:#29232D;color:#FFFCFE;font-size:12px;box-shadow:0 6px 20px #0003}
@media(max-width:700px){.amal-global-nav{position:sticky;top:0;justify-content:flex-start;gap:3px;min-height:50px;padding:6px 8px;overflow-x:auto;overscroll-behavior-x:contain}.amal-global-nav a{flex:0 0 auto;min-width:58px;min-height:40px;flex-direction:column;gap:2px;padding:4px 9px;font-size:10px}.amal-global-nav-icon{font-size:16px}.amal-global-nav-status{bottom:18px}}
@media(prefers-reduced-motion:reduce){.amal-global-nav a{transition:none}}
`;

export function AmalAppNavigation({ currentApp, roles, onNavigate }: AmalAppNavigationProps): React.ReactElement | null {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const isAdmin = roles.includes("admin") || roles.includes("super_admin");
  const destinations = AMAL_APP_DESTINATIONS.filter((entry) => Boolean(entry.href)).map((entry) => {
    const lockedReason = roles.length === 0 && entry.id !== "core"
      ? "يتطلب اعتماد الحساب"
      : entry.id === "customer" && !roles.includes("customer")
      ? "يتطلب حساب زبون"
      : entry.id === "artisan" && !roles.includes("artisan")
        ? "يتطلب حساب حرفي معتمد"
        : entry.id === "admin" && !isAdmin
          ? "يتطلب صلاحية إدارة"
          : "";
    return { ...entry, lockedReason };
  });
  async function open(url: string): Promise<void> {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (onNavigate) await onNavigate(url);
      else await navigateToAmalApp(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر الانتقال إلى مساحة أمال.");
    } finally {
      setBusy(false);
    }
  }
  return React.createElement(React.Fragment, null,
    React.createElement("style", null, AMAL_NAV_STYLES),
    roles.length ? React.createElement("nav", { className: "amal-global-nav", "aria-label": "التنقل بين تطبيقات أمال", "aria-busy": busy },
      ...destinations.map((entry) => React.createElement("a", {
        key: entry.id,
        href: entry.href ?? undefined,
        "aria-current": currentApp === entry.id ? "page" : undefined,
        "aria-disabled": entry.lockedReason ? true : undefined,
        "aria-label": entry.lockedReason ? `${entry.title} — ${entry.lockedReason}` : undefined,
        title: entry.lockedReason || entry.title,
        onClick: (event: React.MouseEvent<HTMLAnchorElement>) => {
          event.preventDefault();
          if (entry.lockedReason) { setError(entry.lockedReason); return; }
          if (entry.id !== currentApp && entry.href) void open(entry.href);
        },
      },
        React.createElement("span", { className: "amal-global-nav-icon", "aria-hidden": true }, entry.icon),
        React.createElement("span", null, entry.title),
      )),
    ) : null,
    error ? React.createElement("p", { className: "amal-global-nav-status", role: "alert" }, error) : null,
  );
}
