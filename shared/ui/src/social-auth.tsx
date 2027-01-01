import React from "react";
import { api, authenticate, type AmalSession } from "./session";
import { FACEBOOK_WEB_APP_ID, GOOGLE_WEB_CLIENT_ID, isCoreAuthHost, redirectToCoreAuth } from "./config";

type SocialRole = "customer" | "artisan";
type SocialProvider = "google" | "facebook";

export function parseSocialRoles(value: string): SocialRole[] {
  return value ? value.split(",") as SocialRole[] : [];
}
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
    if ((id.includes("google") && window.google) || (id.includes("facebook") && window.FB)) {
      resolve();
      return;
    }
    if (existing?.dataset.loaded === "true") {
      reject(new Error("تم تحميل مكتبة تسجيل الدخول لكن واجهتها غير متاحة. أعد تحميل الصفحة."));
      return;
    }
    const script = existing ?? document.createElement("script");
    script.addEventListener("load", () => { script.dataset.loaded = "true"; resolve(); }, { once: true });
    script.addEventListener("error", () => reject(new Error("تعذر تحميل خدمة تسجيل الدخول الخارجية.")), { once: true });
    if (!existing) {
      script.id = id;
      script.src = src;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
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
  const [googleReady, setGoogleReady] = React.useState(false);
  const googleButton = React.useRef<HTMLDivElement>(null);
  const retryGoogle = React.useRef<(() => void) | null>(null);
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
      setGoogleReady(false);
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
            roles: parseSocialRoles(rolesKey),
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
      setGoogleReady(true);
      setError("");
    };
    retryGoogle.current = () => {
      void configureGoogle().catch(reason => {
        if (active) setError(reason instanceof Error ? reason.message : "تعذر تجهيز Google");
      });
    };
    retryGoogle.current();
    return () => { active = false; retryGoogle.current = null; };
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
          roles: parseSocialRoles(rolesKey),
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
    providers.includes("google") ? (GOOGLE_WEB_CLIENT_ID
      ? React.createElement(React.Fragment, null,
          React.createElement("div", { ref: googleButton, className: "social-google-button" }),
          !googleReady ? React.createElement("button", {
            type: "button", className: "primary social-google-retry",
            disabled: busy || props.disabled,
            onClick: () => retryGoogle.current?.(),
          }, error ? "إعادة المحاولة باستخدام Google" : "جارٍ تجهيز تسجيل الدخول باستخدام Google…") : null,
        )
      : React.createElement("p", { className: "muted google-setup-note" }, "Google غير مهيأ بعد: أضف VITE_GOOGLE_CLIENT_ID لإعدادات بناء الواجهة.")) : null,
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
