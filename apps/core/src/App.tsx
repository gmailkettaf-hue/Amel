import { api, AmalAppNavigation, AmalBrandMark, EmailPasswordLogin, SocialAuthButtons, logout, safeHttpUrl } from "@amal/ui";
import { appEntries } from "./config/apps";
import InstallButton from "./InstallButton";
import UnifiedWorkspace from "./UnifiedWorkspace";
import { useCoreApp } from "./useCoreApp";

const appSymbols: Record<string, string> = {
  customer: "⌂", artisan: "✳", organization: "▦", reels: "▶", community: "▤", advertising: "◈", admin: "⌘",
};

export default function App() {
  const { sponsored, session, authLoading, authError, activeApp, navigateToWorkspace, continueToDestination, onAuthenticated } = useCoreApp();
  const roles = session?.user.roles ?? [];
  const isAdmin = roles.includes("admin") || roles.includes("super_admin");
  const publicApps = session ? appEntries : [];
  const adminApp = isAdmin ? appEntries.find((entry) => entry.id === "admin") : undefined;
  const activeAppAllowed = activeApp === "customer" ? roles.includes("customer")
    : activeApp === "artisan" ? roles.includes("artisan")
    : activeApp === "admin" ? isAdmin
    : Boolean(activeApp && roles.length > 0);

  if (activeApp && session && activeAppAllowed) {
    return (
      <main className="amal-home amal-workspace-home" dir="rtl">
        <header className="amal-unified-header">
          <a className="amal-unified-brand" href="/" onClick={(event) => { event.preventDefault(); navigateToWorkspace(null); }}>
            <span className="amal-unified-mark"><AmalBrandMark size={23} /></span>
            <span>أمال</span>
          </a>
          <span className="amal-unified-caption">منصة واحدة · تجربة متصلة</span>
          <button type="button" className="amal-unified-logout" onClick={() => { void logout(); }}>تسجيل الخروج</button>
        </header>
        <AmalAppNavigation currentApp={activeApp} roles={roles} onNavigate={(url) => continueToDestination(url, session)} />
        <UnifiedWorkspace appId={activeApp} onNavigate={(url) => { void continueToDestination(url, session); }} />
      </main>
    );
  }

  return (
    <main className="amal-home" dir="rtl">
      <header className="site-header">
        <a className="wordmark" href="/" aria-label="أمال، الرئيسية">
          <span className="wordmark-symbol"><AmalBrandMark size={25} /></span>
          <span className="wordmark-name">أمال</span>
        </a>
        <div className="header-center">
          <span className="header-orbit" />
          <span>منصة واحدة، مساحات متعددة</span>
        </div>
        <div className="header-actions">
          <InstallButton />
          {session ? <button type="button" className="admin-link" onClick={() => { void logout(); }}>تسجيل الخروج</button> : null}
        {adminApp?.href ? (
          <a className="admin-link" href={adminApp.href} onClick={(event) => { event.preventDefault(); void continueToDestination(adminApp.href!, session); }}>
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
      <AmalAppNavigation currentApp="core" roles={roles} onNavigate={(url) => continueToDestination(url, session)} />

      <section className="discovery-layout" aria-label="اكتشف خدمات أمال">
        <section className="discover-apps" aria-labelledby="apps-heading">
          <div className="section-topline">
            <span className="section-kicker">مساحات أمال</span>
            <span className="section-count">01 — 07</span>
          </div>
          {authError ? <p className="error" role="alert">{authError}</p> : null}
          <div className="apps-intro">
            <div>
              <h1 id="apps-heading">كل ما تبحث عنه،<br /><span>في مكانه.</span></h1>
              <p>تنقّل بين الخدمات والمجتمع والإدارة من تجربة واحدة.</p>
            </div>
            <span className="intro-spark" aria-hidden="true">✳</span>
          </div>

          {!session ? (
            <div className="panel auth-panel" style={{ maxWidth: 520, margin: "0 auto", padding: 24, background: "#fff", border: "1px solid #e5edf6", borderRadius: 18 }}>
              <span className="section-kicker">بوابة الدخول الرئيسية</span>
              <h2 style={{ margin: "8px 0", color: "#203247" }}>مرحباً بك في أمال</h2>
              <p style={{ color: "#64788d", lineHeight: 1.8 }}>أنشئ حسابك أو سجّل الدخول بالبريد الإلكتروني، ثم تابع إلى المساحة التي تسمح بها صلاحياتك.</p>
              {authLoading ? <p role="status">جارٍ التحقق من الجلسة…</p> : null}
              <EmailPasswordLogin roles={[]} onAuthenticated={onAuthenticated} />
              <SocialAuthButtons roles={["customer"]} providers={["google"]} onAuthenticated={onAuthenticated} />
              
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

              const lockedReason = roles.length === 0
                ? "يتطلب اعتماد الحساب"
                : entry.id === "customer" && !roles.includes("customer")
                ? "يتطلب حساب زبون"
                : entry.id === "artisan" && !roles.includes("artisan")
                  ? "يتطلب حساب حرفي معتمد"
                  : entry.id === "admin" && !isAdmin
                    ? "يتطلب صلاحية إدارة"
                    : "";
              return entry.href && !lockedReason ? (
                <a className={`app-card card-${entry.tone}`} href={entry.href} key={entry.id} onClick={(event) => { event.preventDefault(); void continueToDestination(entry.href!, session); }}>
                  {content}
                </a>
              ) : (
                <div className={`app-card app-card-unavailable card-${entry.tone}`} aria-disabled="true" title={lockedReason || "قريباً"} key={entry.id}>
                  {content}
                  <span className="coming-soon">{lockedReason || "قريباً"}</span>
                </div>
              );
            })}
          </nav>
          )}

          {session ? <div className="apps-footnote">
            <span className="footnote-line" />
            <span>كل مساحة تعمل داخل منصة أمال الواحدة.</span>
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
                <a href={safeHttpUrl(sponsored[0].destination_url)} target="_blank" rel="noopener noreferrer" onClick={() => {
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
