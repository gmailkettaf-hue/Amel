import React from "react";
import { API_BASE, api, authenticate, setSession, type AmalSession } from "./session";
import { CORE_APP_URL, FACEBOOK_WEB_APP_ID, GOOGLE_WEB_CLIENT_ID, isCoreAuthHost, redirectToCoreAuth, socialEnv } from "./config";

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
