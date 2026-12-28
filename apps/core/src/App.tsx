import { useEffect, useRef, useState } from "react";
import { api, EmailPasswordLogin, SocialAuthButtons, restoreSession, logout, type AmalSession } from "@amal/ui";
import { appEntries } from "./config/apps";
import InstallButton from "./InstallButton";

const appSymbols: Record<string, string> = {
  customer: "⌂",
  artisan: "✳",
  reels: "▶",
  community: "▤",
  advertising: "◈",
  admin: "⌘",
};

type SponsoredCreative = { campaign_id: string; creative_id: string; title: string; destination_url: string; impressionToken: string; clickToken: string };

export default function App() {
  const [sponsored, setSponsored] = useState<SponsoredCreative[]>([]);
  const [session, setSession] = useState<AmalSession | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const handoffStarted = useRef(false);

  async function continueToDestination(destinationUrl: string, currentSession: AmalSession | null = session): Promise<void> {
    if (handoffStarted.current) return;
    handoffStarted.current = true;
    try {
      const destination = new URL(destinationUrl);
      const targetEntry = appEntries.find(entry => {
        if (!entry.href) return false;
        try {
          const configured = new URL(entry.href, window.location.href);
          const basePath = configured.pathname.endsWith("/") ? configured.pathname : `${configured.pathname}/`;
          return configured.origin === destination.origin &&
            (destination.pathname === configured.pathname || destination.pathname.startsWith(basePath));
        } catch { return false; }
      });
      const localDevelopment = import.meta.env.DEV && destination.protocol === "http:" &&
        (destination.hostname === "localhost" || destination.hostname === "127.0.0.1");
      const currentRoles = currentSession?.user.roles ?? [];
      const administrator = currentRoles.includes("admin") || currentRoles.includes("super_admin");
      const roleAllowsTarget = Boolean(targetEntry && currentRoles.length > 0 && (
        administrator ||
        (targetEntry.id === "customer" && currentRoles.includes("customer")) ||
        (targetEntry.id === "artisan" && currentRoles.includes("artisan")) ||
        targetEntry.id === "reels" || targetEntry.id === "community" || targetEntry.id === "advertising"
      ));
      if ((!localDevelopment && destination.protocol !== "https:") || !roleAllowsTarget) {
        throw new Error("حسابك لا يملك صلاحية فتح هذه المساحة في أمال.");
      }
      const result = await api<{ code: string }>("/api/v1/accounts/handoff", {
        method: "POST", body: JSON.stringify({ targetUrl: destination.toString() }),
      });
      const fragment = new URLSearchParams();
      fragment.set("amal_handoff", result.code);
      if (destination.hash) fragment.set("returnHash", destination.hash);
      destination.hash = fragment.toString();
      window.location.assign(destination.toString());
    } catch (error) {
      handoffStarted.current = false;
      setAuthError(error instanceof Error ? error.message : "تعذر فتح التطبيق المطلوب.");
    }
  }

  function onAuthenticated(current: AmalSession): void {
    setSession(current);
    setAuthError("");
    const returnTo = new URLSearchParams(window.location.search).get("returnTo");
    if (returnTo) void continueToDestination(returnTo, current);
  }

  useEffect(() => {
    let active = true;
    const restoreTimeout = new Promise<null>(resolve => {
      window.setTimeout(() => resolve(null), 8000);
    });
    void Promise.race([restoreSession(), restoreTimeout]).then(current => {
      if (!active || !current) return;
      setSession(current);
      const returnTo = new URLSearchParams(window.location.search).get("returnTo");
      if (returnTo) void continueToDestination(returnTo, current);
    }).catch(error => {
      if (active) setAuthError(error instanceof Error ? error.message : "تعذر استعادة الجلسة.");
    }).finally(() => { if (active) setAuthLoading(false); });
    return () => { active = false; };
  }, []);
  const sponsoredRequestRef = useRef(0);
  const impressionTokenRef = useRef("");
  useEffect(() => {
    const requestId = ++sponsoredRequestRef.current;
    void api<{ items: SponsoredCreative[] }>("/api/v1/advertising/inventory?surface=core")
      .then(result => {
        if (requestId !== sponsoredRequestRef.current) return;
        setSponsored(result.items);
        const first = result.items[0];
        if (first && impressionTokenRef.current !== first.impressionToken) {
          impressionTokenRef.current = first.impressionToken;
          void api("/api/v1/advertising/events", {
            method: "POST",
            body: JSON.stringify({ trackingToken: first.impressionToken }),
          }).catch(() => undefined);
        }
      })
      .catch(() => {
        if (requestId === sponsoredRequestRef.current) setSponsored([]);
      });
    return () => { sponsoredRequestRef.current += 1; };
  }, []);
  const roles = session?.user.roles ?? [];
  const isAdmin = roles.includes("admin") || roles.includes("super_admin");
  const publicApps = appEntries.filter(entry => {
    if (!session || entry.id === "admin") return false;
    if (isAdmin) return true;
    if (entry.id === "customer") return roles.includes("customer");
    if (entry.id === "artisan") return roles.includes("artisan");
    return roles.length > 0;
  });
  const adminApp = isAdmin ? appEntries.find((entry) => entry.id === "admin") : undefined;

  return (
    <main className="amal-home" dir="rtl">
      <header className="site-header">
        <a className="wordmark" href="/" aria-label="أمال، الرئيسية">
          <span className="wordmark-symbol">أ</span>
          <span className="wordmark-name">أمال</span>
        </a>
        <div className="header-center">
          <span className="header-orbit" />
          <span>منصة واحدة، مساحات متعددة</span>
        </div>
        <div className="header-actions">
          <InstallButton />
          {session ? <button type="button" className="admin-link" onClick={() => { void logout().then(() => { setSession(null); window.location.assign("/"); }); }}>تسجيل الخروج</button> : null}
        {adminApp?.href ? (
          <a className="admin-link" href={adminApp.href}>
            <span className="admin-link-icon">⌘</span>
            <span>الإدارة</span>
          </a>
        ) : (
          <span className="admin-link admin-link-disabled" aria-disabled="true">
            <span className="admin-link-icon">⌘</span>
            <span>الإدارة</span>
          </span>
        )}
        </div>
      </header>

      <section className="discovery-layout" aria-label="اكتشف خدمات أمال">
        <section className="discover-apps" aria-labelledby="apps-heading">
          <div className="section-topline">
            <span className="section-kicker">مساحات أمال</span>
            <span className="section-count">01 — 04</span>
          </div>
          {authError ? <p className="error" role="alert">{authError}</p> : null}
          <div className="apps-intro">
            <div>
              <h1 id="apps-heading">كل ما تبحث عنه،<br /><span>في مكانه.</span></h1>
              <p>اختر مساحتك وابدأ رحلتك داخل أمال.</p>
            </div>
            <span className="intro-spark" aria-hidden="true">✳</span>
          </div>

          {!session ? (
            <div className="panel auth-panel" style={{ maxWidth: 520, margin: "0 auto", padding: 24, background: "#fff", border: "1px solid #e5edf6", borderRadius: 18 }}>
              <span className="section-kicker">بوابة الدخول الرئيسية</span>
              <h2 style={{ margin: "8px 0", color: "#203247" }}>مرحباً بك في أمال</h2>
              <p style={{ color: "#64788d", lineHeight: 1.8 }}>أنشئ حسابك أو سجّل الدخول بالبريد الإلكتروني، ثم تابع إلى المساحة التي تسمح بها صلاحياتك.</p>
              {authLoading ? <p role="status">جارٍ التحقق من الجلسة…</p> : null}
              <EmailPasswordLogin roles={[]} disabled={authLoading} onAuthenticated={onAuthenticated} />
              <SocialAuthButtons roles={["customer"]} providers={["google"]} disabled={authLoading} onAuthenticated={onAuthenticated} />
              
            </div>
          ) : (
          <nav className="app-grid" aria-label="التطبيقات المتاحة لحسابك">
            {publicApps.map((entry, index) => {
              const content = (
                <>
                  <span className="app-card-top">
                    <span className="app-card-number">0{index + 1}</span>
                    <span className="app-card-arrow" aria-hidden="true">↗</span>
                  </span>
                  <span className={`app-card-icon icon-${entry.tone}`} aria-hidden="true">
                    {appSymbols[entry.id] ?? entry.mark}
                  </span>
                  <span className="app-card-copy">
                    <strong>{entry.title}</strong>
                    <small>{entry.description}</small>
                  </span>
                </>
              );

              return entry.href ? (
                <a className={`app-card card-${entry.tone}`} href={entry.href} key={entry.id}>
                  {content}
                </a>
              ) : (
                <div className={`app-card app-card-unavailable card-${entry.tone}`} aria-disabled="true" key={entry.id}>
                  {content}
                  <span className="coming-soon">قريباً</span>
                </div>
              );
            })}
          </nav>
          )}

          {session ? <div className="apps-footnote">
            <span className="footnote-line" />
            <span>كل تطبيق يعمل بشكل مستقل، وتجربتك تبدأ من هنا.</span>
          </div> : null}
        </section>

        <section className="ad-space" aria-labelledby="ad-heading">
          <div className="ad-header">
            <div>
              <span className="section-kicker">مساحة العرض</span>
              <h2 id="ad-heading">اكتشف ما حولك.</h2>
            </div>
            <span className="ad-label"><i /> إعلانات ممولة</span>
          </div>

          <div className="ad-canvas">
            <div className="ad-art" aria-hidden="true">
              <div className="art-sun" />
              <div className="art-ring art-ring-one" />
              <div className="art-ring art-ring-two" />
              <div className="art-tile art-tile-one" />
              <div className="art-tile art-tile-two" />
              <div className="art-orb" />
              <span className="art-word">AMAL</span>
            </div>
            <div className="ad-copy">
              {sponsored[0] ? (
                <a href={sponsored[0].destination_url} target="_blank" rel="noopener noreferrer" onClick={() => {
                  void api("/api/v1/advertising/events", {
                    method: "POST",
                    body: JSON.stringify({ trackingToken: sponsored[0].clickToken }),
                  }).catch(() => undefined);
                }}>
                  <span className="ad-overline">إعلان ممول · حملة معتمدة</span>
                  <h3>{sponsored[0].title}</h3>
                  <p>اكتشف العرض من المعلن مباشرة.</p>
                </a>
              ) : (
                <>
                  <span className="ad-overline">مساحة مخصصة للحملات</span>
                  <h3>أفكار جديدة.<br /><em>فرص أقرب.</em></h3>
                  <p>ستظهر هنا الحملات الإعلانية بعد اعتمادها.</p>
                </>
              )}
            </div>
            <span className="ad-corner-mark" aria-hidden="true">أ</span>
            <span className="ad-index">01 / DISPLAY</span>
          </div>

          <div className="ad-bottom">
            <span>مساحة الإعلانات في أمال</span>
            <span className="ad-bottom-decoration"><i /><i /><i /></span>
          </div>
        </section>
      </section>

      {session ? (
        <nav className="core-bottom-nav" aria-label="التنقل السريع بين مساحات أمال">
          <a className="core-bottom-link core-bottom-home" href="/" aria-current="page">
            <span aria-hidden="true">⌂</span><small>الرئيسية</small>
          </a>
          {publicApps.map((entry) => (
            entry.href ? (
              <a className="core-bottom-link" href={entry.href} key={entry.id}>
                <span aria-hidden="true">{appSymbols[entry.id] ?? entry.mark}</span>
                <small>{entry.title}</small>
              </a>
            ) : null
          ))}
          {adminApp?.href ? (
            <a className="core-bottom-link" href={adminApp.href}>
              <span aria-hidden="true">⌘</span><small>الإدارة</small>
            </a>
          ) : null}
        </nav>
      ) : null}

      <footer className="site-footer">
        <span className="footer-brand"><span>أ</span> أمال</span>
        <nav className="footer-legal-links" aria-label="روابط الموقع والسياسات">
          <a href="/pricing.html">الأسعار والاشتراكات</a>
          <a href="/terms.html">شروط الخدمة</a>
          <a href="/privacy.html">سياسة الخصوصية</a>
          <a href="/refunds.html">سياسة الاسترداد</a>
        </nav>
        <span className="footer-caption">AMAL CORE · DISCOVER</span>
      </footer>
    </main>
  );
}
