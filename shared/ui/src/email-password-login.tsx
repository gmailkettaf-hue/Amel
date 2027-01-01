import React from "react";
import { API_BASE, parseAmalSession, setSession, type AmalSession } from "./session";
import { isCoreAuthHost, redirectToCoreAuth, socialEnv } from "./config";

type SocialRole = "customer" | "artisan";
type FirebaseAuthResult = {
  idToken?: unknown;
  email?: unknown;
  localId?: unknown;
  users?: unknown;
  error?: { message?: unknown };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseFirebaseAuthResult(value: unknown): FirebaseAuthResult {
  if (!isRecord(value)) throw new Error("استجابة Firebase غير صالحة.");

  for (const field of ["idToken", "email", "localId"] as const) {
    const fieldValue = value[field];
    if (fieldValue !== undefined && (typeof fieldValue !== "string" || !fieldValue.trim())) {
      throw new Error("استجابة Firebase غير صالحة.");
    }
  }

  const error = value.error;
  if (error !== undefined && error !== null &&
      (!isRecord(error) || (error.message !== undefined && typeof error.message !== "string"))) {
    throw new Error("استجابة Firebase غير صالحة.");
  }

  if (value.users !== undefined && !Array.isArray(value.users)) {
    throw new Error("استجابة Firebase غير صالحة.");
  }

  return value as FirebaseAuthResult;
}

export function hasVerifiedFirebaseEmail(value: FirebaseAuthResult): boolean {
  return Array.isArray(value.users) && value.users.some(user =>
    isRecord(user) && user.emailVerified === true,
  );
}

export function isAlgerianPhoneLoginIdentifier(value: string): boolean {
  return /^(?:\+213|0)(?:5|6|7)\d{8}$/.test(value.trim());
}

const FIREBASE_API_KEY = socialEnv.VITE_FIREBASE_API_KEY?.trim() || socialEnv.FIREBASE_WEB_API_KEY?.trim() || "";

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
  const [loginIdentifier, setLoginIdentifier] = React.useState("");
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
    const result = parseFirebaseAuthResult(await response.json());
    if (!response.ok) {
      const code = typeof result.error?.message === "string" ? result.error.message : "";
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
        if (typeof created.idToken !== "string" || !created.idToken) {
          throw new Error("لم تُرجع Firebase رمز هوية صالحاً بعد إنشاء الحساب.");
        }
        const profile = await firebaseRequest("accounts:update", {
          idToken: created.idToken, displayName: displayName.trim(), returnSecureToken: true,
        });
        await firebaseRequest("accounts:sendOobCode", {
          requestType: "VERIFY_EMAIL", idToken: typeof profile.idToken === "string" ? profile.idToken : created.idToken,
        });
        setMessage("تم إنشاء الحساب. تحقق من بريدك الإلكتروني عبر رابط التفعيل، ثم سجّل الدخول.");
        setMode("login");
        setPassword("");
        return;
      }
      const isPhone = isAlgerianPhoneLoginIdentifier(loginIdentifier);
      const identifier = isPhone ? { phone: loginIdentifier.trim() } : { email: loginIdentifier.trim().toLowerCase() };
      const legacyResponse = await fetchAuthWithTimeout(`${API_BASE}/api/v1/accounts/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ ...identifier, password }),
        credentials: "include",
      });
      if (legacyResponse.ok) {
        const session = parseAmalSession(await legacyResponse.json());
        if (!props.roles.every(role => session.user.roles.includes(role))) {
          throw new Error("هذا الحساب لا يملك صلاحية الدخول إلى هذه المساحة. يحدد المسؤول الأدوار.");
        }
        setSession(session);
        onAuthenticated.current(session);
        return;
      }
      if (isPhone) {
        throw new Error("رقم الهاتف أو كلمة المرور غير صحيحين، أو أن الحساب غير مفعّل.");
      }
      if (legacyResponse.status === 429) {
        throw new Error("محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.");
      }
      if (legacyResponse.status >= 500) {
        throw new Error("خدمة تسجيل الدخول غير متاحة مؤقتاً. أعد المحاولة لاحقاً.");
      }
      if (legacyResponse.status !== 400 && legacyResponse.status !== 401 && legacyResponse.status !== 404) {
        throw new Error("تعذر إكمال تسجيل الدخول. أعد المحاولة.");
      }
      // Older AMAL accounts authenticate against D1 credentials; Firebase is the
      // fallback for accounts created after the Firebase public-auth rollout.
      const signedIn = await firebaseRequest("accounts:signInWithPassword", {
        email: loginIdentifier.trim().toLowerCase(), password, returnSecureToken: true,
      });
      if (typeof signedIn.idToken !== "string" || !signedIn.idToken) throw new Error("لم تُرجع Firebase رمز هوية صالحاً.");
      const accountInfo = await firebaseRequest("accounts:lookup", { idToken: signedIn.idToken });
      if (!hasVerifiedFirebaseEmail(accountInfo)) {
        await firebaseRequest("accounts:sendOobCode", { requestType: "VERIFY_EMAIL", idToken: signedIn.idToken });
        throw new Error("يجب تأكيد بريدك الإلكتروني أولاً. أرسلنا رابط التحقق مجدداً.");
      }
      const response = await fetchAuthWithTimeout(`${API_BASE}/api/v1/accounts/firebase/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ idToken: signedIn.idToken }),
        credentials: "include",
      });
      const sessionPayload: unknown = await response.json();
      if (!response.ok) {
        const errorMessage = isRecord(sessionPayload) && typeof sessionPayload.message === "string"
          ? sessionPayload.message
          : "تعذر ربط حساب Firebase بمنصة أمال.";
        throw new Error(errorMessage);
      }
      const session = parseAmalSession(sessionPayload);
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
      mode === "login"
        ? React.createElement("label", null, "البريد الإلكتروني أو رقم الهاتف",
            React.createElement("input", { type: "text", name: "username", autoComplete: "username", required: true, maxLength: 254, value: loginIdentifier, onChange: (event: React.ChangeEvent<HTMLInputElement>) => setLoginIdentifier(event.target.value), placeholder: "name@example.com أو 0550000000", disabled: busy || props.disabled }),
          )
        : React.createElement("label", null, "البريد الإلكتروني",
            React.createElement("input", { type: "email", name: "email", autoComplete: "username", required: true, maxLength: 254, value: email, onChange: (event: React.ChangeEvent<HTMLInputElement>) => setEmail(event.target.value), placeholder: "name@example.com", disabled: busy || props.disabled }),
          ),
      mode !== "reset" ? React.createElement("label", null, "كلمة المرور",
        React.createElement("input", { type: "password", name: "password", autoComplete: mode === "register" ? "new-password" : "current-password", required: true, minLength: 8, maxLength: 128, value: password, onChange: (event: React.ChangeEvent<HTMLInputElement>) => setPassword(event.target.value), placeholder: "أدخل كلمة المرور", disabled: busy || props.disabled }),
      ) : null,
      React.createElement("button", { type: "submit", className: "primary", disabled: busy || props.disabled || !(mode === "login" ? loginIdentifier.trim() : email.trim()) || (mode !== "reset" && !password) },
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
