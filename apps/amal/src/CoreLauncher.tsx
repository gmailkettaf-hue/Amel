import { useEffect, useMemo, useState } from "react";
import { AmalBrandMark, isAdminRole, type AmalSession } from "@amal/ui";
import { appEntries, type AppEntry } from "./config/apps";
import InstallButton from "./InstallButton";
import SignInDialog from "./SignInDialog";

type Props = {
  session: AmalSession | null;
  sponsored?: unknown[];
  authLoading: boolean;
  authError: string;
  onAuthenticated: (session: AmalSession) => void;
  onNavigate: (path: string) => void;
};

const appSymbols: Record<AppEntry["id"], string> = {
  customer: "ع",
  artisan: "ح",
  organization: "▦",
  reels: "▶",
  community: "▤",
  advertising: "◈",
  admin: "⌘",
};

function canOpen(entry: AppEntry, session: AmalSession | null): boolean {
  if (entry.id === "reels") return true;
  if (!session) return true;
  const roles = session.user.roles ?? [];
  if (entry.id === "customer") return roles.includes("customer") || roles.includes("artisan");
  if (entry.id === "artisan") return roles.includes("artisan");
  if (entry.id === "admin" || entry.id === "advertising") return isAdminRole(roles);
  return roles.length > 0;
}

export default function CoreLauncher(props: Props) {
  const [query, setQuery] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const [accessError, setAccessError] = useState("");

  useEffect(() => {
    if (!props.session || !pendingPath) return;
    const entry = appEntries.find(item => item.href === pendingPath);
    setPendingPath(null);
    setAuthOpen(false);
    if (entry && canOpen(entry, props.session)) props.onNavigate(pendingPath);
    else setAccessError("لا يملك هذا الحساب صلاحية فتح هذه المساحة.");
  }, [props.session, pendingPath, props.onNavigate]);

  const visibleApps = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("ar");
    return appEntries.filter(entry => !normalized ||
      entry.title.toLocaleLowerCase("ar").includes(normalized) ||
      entry.description.toLocaleLowerCase("ar").includes(normalized));
  }, [query]);

  function openApp(entry: AppEntry): void {
    setAccessError("");
    if (!entry.href) {
      setAccessError("هذه المساحة غير متاحة حالياً.");
      return;
    }
    if (entry.id === "reels") {
      props.onNavigate(entry.href);
      return;
    }
    if (!props.session) {
      setPendingPath(entry.href);
      setAuthOpen(true);
      return;
    }
    if (canOpen(entry, props.session)) props.onNavigate(entry.href);
    else setAccessError("لا يملك هذا الحساب صلاحية فتح هذه المساحة.");
  }

  function openAccount(): void {
    if (!props.session) {
      setPendingPath(null);
      setAuthOpen(true);
      return;
    }
    const roles = props.session.user.roles ?? [];
    const destination = roles.includes("artisan") ? "/artisan/"
      : roles.includes("customer") ? "/customer/"
      : isAdminRole(roles) ? "/admin/" : null;
    if (destination) props.onNavigate(destination);
    else setAccessError("لا توجد مساحة عمل مفعّلة لهذا الحساب.");
  }

  return (
    <main className="amal-home android-launcher android-home-screen" dir="rtl">
      <div className="android-wallpaper" aria-hidden="true"><i /><i /><i /><i /></div>

      <header className="android-launcher-header">
        <a className="android-brand" href="/" onClick={event => event.preventDefault()} aria-label="أمال، الشاشة الرئيسية">
          <span className="android-brand-icon"><AmalBrandMark size={19} /></span>
          <span>أمال</span>
        </a>
        <div className="android-header-actions"><InstallButton /></div>
      </header>

      <section className="android-home-content" aria-label="تطبيقات أمال">
        <div className="android-home-welcome">
          <span>مرحباً بك في أمال</span>
          <strong>كل مساحاتك في مكان واحد</strong>
        </div>
        {props.authError || accessError ? (
          <p className="android-error" role="alert">{accessError || props.authError}</p>
        ) : null}
        {props.authLoading ? <p className="android-loading" role="status">جارٍ التحقق من الجلسة…</p> : null}

        <div className="android-home-grid" aria-label="مساحات المنصة">
          {visibleApps.map(entry => {
            const locked = entry.id !== "reels" && props.session && !canOpen(entry, props.session);
            return (
              <button
                className={`android-home-app android-tone-${entry.tone}`}
                type="button"
                key={entry.id}
                onClick={() => openApp(entry)}
                aria-label={entry.title}
                aria-disabled={Boolean(locked)}
                title={entry.description}
              >
                <span className="android-home-icon" aria-hidden="true">
                  <span>{appSymbols[entry.id] ?? entry.mark}</span>
                  {locked ? <i className="android-home-lock">•</i> : null}
                </span>
                <strong>{entry.title}</strong>
              </button>
            );
          })}
        </div>
        {!visibleApps.length ? <p className="android-empty">لا توجد تطبيقات تطابق البحث.</p> : null}
      </section>

      <form className="android-search android-home-search" role="search" onSubmit={event => event.preventDefault()}>
        <input
          aria-label="ابحث عن تطبيق"
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="بحث"
        />
        <button type="button" aria-label="مسح البحث" onClick={() => setQuery("")}><span aria-hidden="true">⌕</span></button>
      </form>

      <nav className="android-dock android-home-dock" aria-label="التطبيقات السريعة">
        <button type="button" onClick={() => openApp(appEntries.find(entry => entry.id === "customer")!)}>
          <span aria-hidden="true">ع</span><small>العميل</small>
        </button>
        <button type="button" onClick={() => openApp(appEntries.find(entry => entry.id === "artisan")!)}>
          <span aria-hidden="true">ح</span><small>الحرفي</small>
        </button>
        <button type="button" onClick={() => openApp(appEntries.find(entry => entry.id === "reels")!)}>
          <span aria-hidden="true">▶</span><small>Reels</small>
        </button>
        <button type="button" onClick={openAccount}>
          <span aria-hidden="true">◉</span><small>حسابي</small>
        </button>
      </nav>

      {authOpen ? (
        <SignInDialog
          authLoading={props.authLoading}
          onAuthenticated={props.onAuthenticated}
          onClose={() => { setAuthOpen(false); setPendingPath(null); }}
        />
      ) : null}
    </main>
  );
}
