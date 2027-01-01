import { AmalAppNavigation, AmalBrandMark, isAdminRole, logout } from "@amal/ui";
import CoreLauncher from "./CoreLauncher";
import InstallButton from "./InstallButton";
import UnifiedWorkspace from "./UnifiedWorkspace";
import { useCoreApp } from "./useCoreApp";

export default function App() {
  const { sponsored, session, authLoading, authError, activeApp, navigateToWorkspace, continueToDestination, onAuthenticated } = useCoreApp();
  const roles = session?.user.roles ?? [];
  const isAdmin = isAdminRole(roles);
  const activeAppAllowed = activeApp === "customer" ? roles.includes("customer")
    : activeApp === "artisan" ? roles.includes("artisan")
    : activeApp === "admin" ? isAdmin
    : Boolean(activeApp && roles.length > 0);

  const isPublicWorkspace = activeApp === "reels";

  if (activeApp && ((session && activeAppAllowed) || isPublicWorkspace)) {
    return (
      <main className="amal-home amal-workspace-home" dir="rtl">
        <header className="amal-unified-header">
          <a className="amal-unified-brand" href="/" onClick={(event) => { event.preventDefault(); navigateToWorkspace(null); }}>
            <span className="amal-unified-mark"><AmalBrandMark size={23} /></span>
            <span>أمال</span>
          </a>
          <span className="amal-unified-caption">منصة واحدة · تجربة متصلة</span>
          <InstallButton />
          {session ? <button type="button" className="amal-unified-logout" onClick={() => { void logout(); }}>تسجيل الخروج</button> : <button type="button" className="amal-unified-logout" onClick={() => navigateToWorkspace(null)}>الرئيسية</button>}
        </header>
        <AmalAppNavigation currentApp={activeApp} roles={roles} onNavigate={(url) => continueToDestination(url, session)} />
        <UnifiedWorkspace appId={activeApp} onNavigate={(url) => { void continueToDestination(url, session); }} />
      </main>
    );
  }

  return (
    <CoreLauncher
      session={session}
      sponsored={sponsored}
      authLoading={authLoading}
      authError={authError}
      onAuthenticated={onAuthenticated}
      onNavigate={(path) => { void continueToDestination(new URL(path, window.location.origin).toString(), session); }}
    />
  );
}
