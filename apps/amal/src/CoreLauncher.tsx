import { useEffect, useState } from "react";
import { AmalBrandMark, EmailPasswordLogin, SocialAuthButtons, isAdminRole, logout, type AmalSession } from "@amal/ui";
import { appEntries } from "./config/apps";
import InstallButton from "./InstallButton";
import { SponsoredDisplay } from "./SponsoredDisplay";
import CoreReelsStrip from "./CoreReelsStrip";
import type { SponsoredCreative } from "./useCoreSponsoredInventory";

const appAccents: Record<string, string> = {
  customer: "customer",
  artisan: "artisan",
  organization: "organization",
  reels: "reels",
  community: "community",
  advertising: "advertising",
  admin: "admin",
};

function canOpenApp(appId: string, roles: string[]): boolean {
  if (appId === "reels") return true;
  if (appId === "customer") return roles.includes("customer");
  if (appId === "artisan") return roles.includes("artisan");
  if (appId === "admin") return isAdminRole(roles);
  return roles.length > 0;
}

export default function CoreLauncher(props: {
  session: AmalSession | null;
  sponsored: SponsoredCreative[];
  authLoading: boolean;
  authError: string;
  onAuthenticated: (session: AmalSession) => void;
  onNavigate: (path: string) => void;
}) {
  const [authOpen, setAuthOpen] = useState(false);
  const [accessError, setAccessError] = useState("");
  const [pendingAppId, setPendingAppId] = useState<string | null>(null);
  const roles = props.session?.user.roles ?? [];

  useEffect(() => {
    if (!props.session || !pendingAppId) return;
    const destination = appEntries.find(entry => entry.id === pendingAppId)?.href;
    setPendingAppId(null);
    if (destination) props.onNavigate(destination);
  }, [props.session, pendingAppId, props.onNavigate]);

  function openApp(appId: string, href: string | null): void {
    if (!href) return;
    if (!canOpenApp(appId, roles)) {
      setAccessError(props.session ? "هذه المساحة تتطلب نوع حساب أو صلاحية مختلفة." : "سجّل الدخول أولاً للوصول إلى هذه المساحة.");
      if (!props.session) {
        setPendingAppId(appId);
        setAuthOpen(true);
      }
      return;
    }
    setAccessError("");
    props.onNavigate(href);
  }

  return (
    <main className="launcher core-launcher" dir="rtl">
      <div className="launcher-atmosphere" aria-hidden="true"><i /><i /><i /></div>
      <header className="launcher-header">
        <a className="launcher-brand" href="/" onClick={event => event.preventDefault()}><span className="launcher-brand-mark"><AmalBrandMark size={24} /></span><span>أمال</span></a>
        <span className="launcher-header-note">منصة واحدة · فرص وخدمات ومجتمع</span>
        <InstallButton />
        {props.session
          ? <button className="launcher-login-trigger" type="button" onClick={() => { void logout(); }}>خروج</button>
          : <button className="launcher-login-trigger" type="button" onClick={() => setAuthOpen(true)}>دخول <span aria-hidden="true">⌁</span></button>}
      </header>

      <section className="launcher-hero core-launcher-hero">
        <p className="launcher-eyebrow">مرحباً بك في أمال</p>
        <h1>كل أمال، <em>من مكان واحد.</em></h1>
        <p className="launcher-subtitle">اكتشف الخدمات، اعرض خبرتك، شاهد الأعمال، وتواصل مع مجتمع أمال من خلال بوابة موحدة.</p>
        {props.session ? <p className="core-launcher-welcome">مرحباً {props.session.user.displayName}، اختر المساحة التي تريدها.</p> : <p className="core-launcher-welcome">يمكنك مشاهدة Reels دون تسجيل، وبقية المساحات تتطلب الدخول والصلاحية المناسبة.</p>}
        {props.authError || accessError ? <p className="launcher-error" role="alert">{accessError || props.authError}</p> : null}
      </section>

      <CoreReelsStrip onOpen={() => props.onNavigate("/reels/")} />

      <section className="core-launcher-layout" aria-label="المحتوى المميز">
        <SponsoredDisplay creative={props.sponsored[0]} />
      </section>

      <nav className="core-app-dock" aria-label="التنقل بين تطبيقات أمال">
        {appEntries.map(entry => {
          const allowed = canOpenApp(entry.id, roles);
          return (
            <button
              className={`core-app-dock-button core-app-dock-button--${appAccents[entry.id] ?? "customer"}`}
              key={entry.id}
              type="button"
              onClick={() => openApp(entry.id, entry.href)}
              aria-label={allowed ? entry.title : `${entry.title} — يتطلب تسجيل الدخول أو صلاحية مناسبة`}
              data-requires-auth={!allowed}
              title={allowed ? entry.title : "يتطلب تسجيل الدخول أو صلاحية مناسبة"}
            >
              <span className="core-app-dock-mark" aria-hidden="true">{entry.mark}</span>
              <span className="core-app-dock-label">{entry.title}</span>
            </button>
          );
        })}
      </nav>

      {authOpen ? <div className="launcher-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setAuthOpen(false); }}>
        <section className="launcher-auth glass-dialog" role="dialog" aria-modal="true" aria-label="تسجيل الدخول إلى أمال">
          <button className="launcher-close" type="button" onClick={() => setAuthOpen(false)} aria-label="إغلاق">×</button>
          <span className="launcher-auth-mark"><AmalBrandMark size={28} /></span><h2>مرحباً بك في أمال</h2><p>حساب واحد للوصول إلى مساحات المنصة حسب صلاحياتك.</p>
          {props.authLoading ? <p role="status">جارٍ التحقق من الجلسة…</p> : null}
          <EmailPasswordLogin roles={[]} onAuthenticated={session => { props.onAuthenticated(session); setAuthOpen(false); }} />
          <SocialAuthButtons roles={[]} providers={["google"]} onAuthenticated={session => { props.onAuthenticated(session); setAuthOpen(false); }} />
        </section>
      </div> : null}
    </main>
  );
}
