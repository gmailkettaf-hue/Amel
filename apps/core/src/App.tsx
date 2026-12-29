import { useEffect, useRef, useState } from "react";
import { api, AmalAppNavigation, AmalHammerMark, EmailPasswordLogin, SocialAuthButtons, restoreSession, logout, type AmalSession } from "@amal/ui";
import { appEntries } from "./config/apps";
import InstallButton from "./InstallButton";
import UnifiedWorkspace, { type WorkspaceAppId } from "./UnifiedWorkspace";

const appSymbols: Record<string, string> = {
  customer: "⌂",
  artisan: "✳",
  organization: "▦",
  reels: "▶",
  community: "▤",
  advertising: "◈",
  admin: "⌘",
};

type SponsoredCreative = { campaign_id: string; creative_id: string; title: string; destination_url: string; impressionToken: string; clickToken: string };

const WORKSPACE_IDS: WorkspaceAppId[] = ["customer", "artisan", "admin", "organization", "reels", "advertising", "community"];

function workspaceAppFromPath(pathname: string): WorkspaceAppId | null {
  const segment = pathname.split("/").filter(Boolean)[0];
  return WORKSPACE_IDS.includes(segment as WorkspaceAppId) ? segment as WorkspaceAppId : null;
}

export default function App() {
  const [sponsored, setSponsored] = useState<SponsoredCreative[]>([]);
  const [session, setSession] = useState<AmalSession | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const authGenerationRef = useRef(0);
  const [activeApp, setActiveApp] = useState<WorkspaceAppId | null>(() => workspaceAppFromPath(window.location.pathname));

  function navigateToWorkspace(appId: WorkspaceAppId | null, suffix = "", search = "", hash = ""): void {
    const pathname = appId ? `/${appId}${suffix}` : "/";
    window.history.pushState({}, "", `${pathname}${search}${hash}`);
    window.dispatchEvent(new PopStateEvent("popstate"));
    setActiveApp(appId);
    setAuthError("");
  }

  async function continueToDestination(destinationUrl: string, currentSession: AmalSession | null = session): Promise<void> {
    try {
      const destination = new URL(destinationUrl, window.location.href);
      const hostMatch = destination.hostname.match(/^(?:staging\.)?amal-(customer|artisan|admin|reels|community|advertising)\.pages\.dev$/);
      const pathApp = workspaceAppFromPath(destination.pathname);
      const targetApp = (hostMatch?.[1] as WorkspaceAppId | undefined) ?? pathApp;
      const isCoreDestination = !targetApp && (
        destination.hostname === window.location.hostname ||
        destination.hostname === "amal-core.pages.dev" ||
        destination.hostname === "localhost" ||
        destination.hostname === "127.0.0.1"
      );

      if (!targetApp && isCoreDestination) {
        navigateToWorkspace(null, "", destination.search, destination.hash);
        return;
      }

      const roles = currentSession?.user.roles ?? [];
      const isAdmin = roles.includes("admin") || roles.includes("super_admin");
      const allowed = Boolean(targetApp && roles.length > 0 && (
        (targetApp === "customer" && roles.includes("customer")) ||
        (targetApp === "artisan" && roles.includes("artisan")) ||
        (targetApp === "admin" && isAdmin) ||
        (targetApp !== "customer" && targetApp !== "artisan" && targetApp !== "admin")
      ));
      const localDevelopment = import.meta.env.DEV && destination.protocol === "http:" &&
        (destination.hostname === "localhost" || destination.hostname === "127.0.0.1");
      if ((!localDevelopment && destination.protocol !== "https:") || !allowed || !targetApp) {
        throw new Error("حسابك لا يملك صلاحية فتح هذه المساحة في أمال.");
      }

      const isCanonicalAppHost = Boolean(hostMatch);
      const suffix = isCanonicalAppHost
        ? (destination.pathname === "/" ? "" : destination.pathname)
        : (pathApp ? destination.pathname.slice(`/${pathApp}`.length) : "");
      navigateToWorkspace(targetApp, suffix, destination.search, destination.hash);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "تعذر فتح المساحة المطلوبة.");
    }
  }

  function consumeReturnTo(): string | null {
    const current = new URL(window.location.href);
    const destination = current.searchParams.get("returnTo");
    if (destination) {
      current.searchParams.delete("returnTo");
      window.history.replaceState({}, "", `${current.pathname}${current.search}${current.hash}`);
    }
    return destination;
  }

  function onAuthenticated(current: AmalSession): void {
    authGenerationRef.current += 1;
    setAuthLoading(false);
    setSession(current);
    setAuthError("");
    const returnTo = consumeReturnTo();
    if (returnTo) void continueToDestination(returnTo, current);
  }

  useEffect(() => {
    let active = true;
    const restoreGeneration = authGenerationRef.current;
    const restoreTimeout = new Promise<null>(resolve => {
      window.setTimeout(() => resolve(null), 8000);
    });
    const restoreRequest = Promise.resolve().then(() => restoreSession());
    void Promise.race([restoreRequest, restoreTimeout]).then(current => {
      if (!active || authGenerationRef.current !== restoreGeneration || !current) return;
      setSession(current);
      const returnTo = consumeReturnTo();
      if (returnTo) void continueToDestination(returnTo, current);
    }).catch(error => {
      if (active && authGenerationRef.current === restoreGeneration) {
        setAuthError(error instanceof Error ? error.message : "تعذر استعادة الجلسة.");
      }
    }).finally(() => { if (active) setAuthLoading(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const syncRoute = () => setActiveApp(workspaceAppFromPath(window.location.pathname));
    const syncLogout = () => {
      authGenerationRef.current += 1;
      setSession(null);
      setActiveApp(null);
      window.history.replaceState({}, "", "/");
    };
    window.addEventListener("popstate", syncRoute);
    window.addEventListener("amal:session-cleared", syncLogout);
    return () => {
      window.removeEventListener("popstate", syncRoute);
      window.removeEventListener("amal:session-cleared", syncLogout);
    };
  }, []);

  useEffect(() => {
    if (!session || !activeApp) return;
    const roles = session.user.roles ?? [];
    const allowed = activeApp === "customer" ? roles.includes("customer")
      : activeApp === "artisan" ? roles.includes("artisan")
      : activeApp === "admin" ? roles.includes("admin") || roles.includes("super_admin")
      : roles.length > 0;
    if (!allowed) {
      window.history.replaceState({}, "", "/");
      setActiveApp(null);
      setAuthError("هذا الحساب لا يملك صلاحية فتح هذه المساحة.");
    }
  }, [session, activeApp]);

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
            <span className="amal-unified-mark"><AmalHammerMark size={23} /></span>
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
          <span className="wordmark-symbol"><AmalHammerMark size={25} /></span>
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
