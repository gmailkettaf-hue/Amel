import { AmalAppNavigation, AmalBrandMark, EmailPasswordLogin, SocialAuthButtons, isAdminRole, logout } from "@amal/ui";
import { appEntries } from "./config/apps";
import InstallButton from "./InstallButton";
import UnifiedWorkspace from "./UnifiedWorkspace";
import { useCoreApp } from "./useCoreApp";
import { SponsoredDisplay } from "./SponsoredDisplay";

const appSymbols: Record<string, string> = {
  customer: "⌂", artisan: "✳", organization: "▦", reels: "▶", community: "▤", advertising: "◈", admin: "⌘",
};

export default function App() {
  const { sponsored, session, authLoading, authError, activeApp, navigateToWorkspace, continueToDestination, onAuthenticated } = useCoreApp();
  const roles = session?.user.roles ?? [];
  const isAdmin = isAdminRole(roles);
  const publicApps = session ? appEntries : [];
  const adminApp = isAdmin ? appEntries.find((entry) => entry.id === "admin") : undefined;
  const activeAppAllowed = activeApp === "customer" ? roles.includes("customer") || roles.includes("artisan")
    : activeApp === "artisan" ? roles.includes("artisan")
    : activeApp === "admin" ? isAdmin
    : Boolean(activeApp && roles.length > 0);

  const isPublicWorkspace = activeApp === "reels";
  const isPublicCustomerDirectory = activeApp === "customer" && !session;

  if (activeApp && ((session && activeAppAllowed) || isPublicWorkspace || isPublicCustomerDirectory)) {
    return (
      <main className="amal-home amal-workspace-home" dir="rtl">
        <header className="amal-unified-header">
          <a className="amal-unified-brand" href="/" onClick={(event) => { event.preventDefault(); navigateToWorkspace(null); }}>
            <span className="amal-unified-mark"><AmalBrandMark size={23} /></span>
            <span>أمال</span>
          </a>
          <span className="amal-unified-caption">منصة واحدة · تجربة متصلة</span>
          {session ? <button type="button" className="amal-unified-logout" onClick={() => { void logout(); }}>تسجيل الخروج</button> : <button type="button" className="amal-unified-logout" onClick={() => navigateToWorkspace(null)}>الرئيسية</button>}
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
            <div className="panel auth-panel">
              <span className="section-kicker">بوابة الدخول الرئيسية</span>
              <h2>مرحباً بك في أمال</h2>
              <p>أنشئ حسابك أو سجّل الدخول بالبريد الإلكتروني، ثم تابع إلى المساحة التي تسمح بها صلاحياتك.</p>
              {authLoading ? <p role="status">جارٍ التحقق من الجلسة…</p> : null}
              <EmailPasswordLogin roles={[]} onAuthenticated={onAuthenticated} />
              <SocialAuthButtons roles={["customer"]} providers={["google"]} onAuthenticated={onAuthenticated} />
              <a className="public-reels-link" href="/reels/" onClick={(event) => { event.preventDefault(); navigateToWorkspace("reels"); }}>مشاهدة Reels دون تسجيل الدخول</a>
              <a className="public-reels-link" href="/customer/?view=explore" onClick={(event) => { event.preventDefault(); navigateToWorkspace("customer", "/", "?view=explore"); }}>تصفح دليل الحرفيين دون تسجيل</a>
              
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

        <SponsoredDisplay creative={sponsored[0]} />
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
