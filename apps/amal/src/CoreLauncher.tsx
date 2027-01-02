import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { API_BASE, AmalBrandMark, isAdminRole, logout, safeMediaUrl, type AmalSession } from "@amal/ui";
import { appEntries, type AppEntry } from "./config/apps";
import InstallButton from "./InstallButton";
import SignInDialog from "./SignInDialog";
import { SponsoredDisplay } from "./SponsoredDisplay";
import CoreReelsStrip, { type ReelPreview } from "./CoreReelsStrip";
const ReelVideo = lazy(() => import("../../reels/src/components/ReelVideo"));
import type { SponsoredCreative } from "./useCoreSponsoredInventory";

type Props = {
  session: AmalSession | null;
  sponsored?: SponsoredCreative[];
  authLoading: boolean;
  authError: string;
  onAuthenticated: (session: AmalSession) => void;
  onNavigate: (path: string) => void;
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

function resolveReelMediaUrl(value: string | null | undefined): string | undefined {
  const mediaUrl = safeMediaUrl(value);
  if (!mediaUrl) return undefined;
  return mediaUrl.startsWith("/") ? `${API_BASE}${mediaUrl}` : mediaUrl;
}

export default function CoreLauncher(props: Props) {
  const [authOpen, setAuthOpen] = useState(false);
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const [accessError, setAccessError] = useState("");
  const [activeReel, setActiveReel] = useState<ReelPreview | null>(null);
  const activeVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!activeReel) return;
    const previousBodyOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setActiveReel(null);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
    };
  }, [activeReel]);

  useEffect(() => {
    if (!props.session || !pendingPath) return;
    const entry = appEntries.find(item => item.href === pendingPath);
    setPendingPath(null);
    setAuthOpen(false);
    if (entry && canOpen(entry, props.session)) props.onNavigate(pendingPath);
    else setAccessError("لا يملك هذا الحساب صلاحية فتح هذه المساحة.");
  }, [props.session, pendingPath, props.onNavigate]);

  function handleAuthenticated(session: AmalSession): void {
    setAuthOpen(false);
    setAccessError("");
    props.onAuthenticated(session);
  }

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

  const activeReelMediaUrl = resolveReelMediaUrl(activeReel?.media_url);
  const activeReelPosterUrl = resolveReelMediaUrl(activeReel?.poster_url);

  return (
    <main className="launcher core-launcher android-green-bg" dir="rtl">
      <div className="launcher-atmosphere" aria-hidden="true"><i /><i /><i /></div>

      <header className="launcher-header">
        <a className="launcher-brand" href="/" onClick={event => event.preventDefault()} aria-label="أمال، الصفحة الرئيسية">
          <span className="launcher-brand-mark"><AmalBrandMark size={24} /></span>
          <span>أمال</span>
        </a>
        <span className="launcher-header-note">منصة واحدة · فرص وخدمات ومجتمع</span>
        <InstallButton />
        {props.session
          ? <button className="launcher-login-trigger" type="button" onClick={() => { void logout(); }}>خروج</button>
          : <button className="launcher-login-trigger" type="button" onClick={() => { setPendingPath(null); setAuthOpen(true); }}>دخول <span aria-hidden="true">⌁</span></button>}
      </header>

      <section className="launcher-hero core-launcher-hero">
        <p className="launcher-eyebrow">مرحباً بك في أمال</p>
        <h1>كل أمال، <em>من مكان واحد.</em></h1>
        <p className="launcher-subtitle">اكتشف الخدمات، اعرض خبرتك، شاهد الأعمال، وتواصل مع مجتمع أمال من خلال بوابة موحدة.</p>
        <p className="core-launcher-welcome">
          {props.session
            ? `مرحباً ${props.session.user.displayName}، اختر المساحة التي تريدها.`
            : "يمكنك مشاهدة Reels دون تسجيل، وبقية المساحات تتطلب الدخول والصلاحية المناسبة."}
        </p>
        {props.authLoading ? <p className="launcher-loading" role="status">جارٍ التحقق من الجلسة…</p> : null}
        {props.authError || accessError
          ? <p className="launcher-error" role="alert">{accessError || props.authError}</p>
          : null}
      </section>

      <section className="core-launcher-layout" aria-label="المحتوى المميز">
        <SponsoredDisplay creative={props.sponsored?.[0]} />
      </section>

      <CoreReelsStrip
        onOpen={reel => setActiveReel(reel)}
        onOpenAll={() => props.onNavigate("/reels/")}
      />

      <nav className="core-app-dock" aria-label="التنقل بين تطبيقات أمال">
        {appEntries.map(entry => {
          const allowed = canOpen(entry, props.session);
          return (
            <button
              className={`core-app-dock-button core-app-dock-button--${entry.id}`}
              key={entry.id}
              type="button"
              onClick={() => openApp(entry)}
              aria-label={allowed ? entry.title : `${entry.title} — يتطلب تسجيل الدخول أو صلاحية مناسبة`}
              aria-disabled={Boolean(props.session && !allowed)}
              title={allowed ? entry.title : "يتطلب تسجيل الدخول أو صلاحية مناسبة"}
            >
              <span className="core-app-dock-mark" aria-hidden="true">{entry.mark}</span>
              <span className="core-app-dock-label">{entry.title}</span>
            </button>
          );
        })}
      </nav>

      {activeReel ? (
        <div
          className="core-reels-viewer"
          role="dialog"
          aria-modal="true"
          aria-label="مشاهدة Reel"
          onClick={event => { if (event.target === event.currentTarget) setActiveReel(null); }}
        >
          <section className="core-reels-viewer-panel" dir="rtl">
            <header className="core-reels-viewer-header">
              <span className="core-reels-viewer-brand"><AmalBrandMark size={20} /> أمال <b>REELS</b></span>
              <button type="button" className="core-reels-viewer-close" autoFocus onClick={() => setActiveReel(null)} aria-label="إغلاق المشاهدة">×</button>
            </header>
            <div className="core-reels-viewer-stage">
              {activeReelMediaUrl ? (
                <Suspense fallback={<p className="core-reels-viewer-loading" role="status">جارٍ فتح المقطع…</p>}>
                  <ReelVideo
                    src={activeReelMediaUrl}
                    reelId={activeReel.reel_id}
                    poster={activeReelPosterUrl}
                    title={activeReel.caption?.trim() || "مقطع من مجتمع أمال"}
                    activeVideoRef={activeVideoRef}
                    onPlay={() => {}}
                  />
                </Suspense>
              ) : (
                <div className="core-reels-viewer-unavailable">
                  {activeReelPosterUrl ? <img src={activeReelPosterUrl} alt="" /> : <span aria-hidden="true">أ</span>}
                  <p>الفيديو غير متاح حالياً.</p>
                </div>
              )}
            </div>
            <p className="core-reels-viewer-caption">{activeReel.caption?.trim() || (activeReel.publisher_type === "artisan" ? "عمل حرفي جديد" : "من مجتمع أمال")}</p>
          </section>
        </div>
      ) : null}

      {authOpen ? (
        <SignInDialog
          authLoading={props.authLoading}
          onAuthenticated={handleAuthenticated}
          onClose={() => { setAuthOpen(false); setPendingPath(null); }}
        />
      ) : null}
    </main>
  );
}
