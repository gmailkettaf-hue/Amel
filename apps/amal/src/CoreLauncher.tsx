import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { API_BASE, AmalBrandMark, isAdminRole, logout, safeMediaUrl, type AmalSession } from "@amal/ui";
import { appEntries, type AppEntry } from "./config/apps";
import InstallButton from "./InstallButton";
import PersonalProfileShortcut from "./PersonalProfileShortcut";
import SignInDialog from "./SignInDialog";
import { SponsoredDisplay } from "./SponsoredDisplay";
import CoreReelsStrip, { type ReelPreview } from "./CoreReelsStrip";
import SubscribedArtisansStrip from "./SubscribedArtisansStrip";
import JobsOpportunitiesStrip from "./JobsOpportunitiesStrip";
import JobsDirectoryDialog from "./JobsDirectoryDialog";
import ArtisanProfileDialog from "./ArtisanProfileDialog";
import type { ArtisanPreview } from "./artisanDirectoryTypes";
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
  const [activeReels, setActiveReels] = useState<ReelPreview[]>([]);
  const [activeReelIndex, setActiveReelIndex] = useState(0);
  const [selectedSubscribedArtisan, setSelectedSubscribedArtisan] = useState<ArtisanPreview | null>(null);
  const [jobsDirectoryOpen, setJobsDirectoryOpen] = useState(false);
  const activeVideoRef = useRef<HTMLVideoElement | null>(null);
  const reelsStageRef = useRef<HTMLDivElement | null>(null);
  const initialReelIndexRef = useRef(0);
  const activeReel = activeReels[activeReelIndex] ?? null;

  useEffect(() => {
    if (!activeReel) return;
    const previousBodyOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setActiveReels([]);
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const stage = reelsStageRef.current;
        if (!stage) return;
        const direction = event.key === "ArrowDown" ? 1 : -1;
        const nextIndex = Math.max(0, Math.min(activeReels.length - 1, activeReelIndex + direction));
        stage.scrollTo({ top: nextIndex * stage.clientHeight, behavior: "smooth" });
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
    };
  }, [activeReel, activeReelIndex, activeReels.length]);

  useEffect(() => {
    const stage = reelsStageRef.current;
    if (!activeReels.length || !stage) return;
    stage.scrollTop = initialReelIndexRef.current * stage.clientHeight;
  }, [activeReels]);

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


  return (
    <main className="launcher core-launcher android-green-bg" dir="rtl">
      <div className="launcher-atmosphere" aria-hidden="true"><i /><i /><i /></div>

      <header className="launcher-header">
        <a className="launcher-brand" href="/" onClick={event => event.preventDefault()} aria-label="أمال، الصفحة الرئيسية">
          <span className="launcher-brand-mark"><AmalBrandMark size={24} /></span>
          <span>أمال</span>
        </a>
        <span className="launcher-header-note">منصة واحدة · فرص وخدمات ومجتمع</span>
        {props.session ? <PersonalProfileShortcut session={props.session} onNavigate={props.onNavigate} /> : null}
        <InstallButton />
        {props.session
          ? <button className="launcher-login-trigger" type="button" onClick={() => { void logout(); }}>خروج</button>
          : <button className="launcher-login-trigger" type="button" onClick={() => { setPendingPath(null); setAuthOpen(true); }}>دخول <span aria-hidden="true">⌁</span></button>}
      </header>

      {(props.authLoading || props.authError || accessError) ? (
        <div className="core-launcher-feedback" aria-live="polite">
          {props.authLoading ? <p className="launcher-loading" role="status">جارٍ التحقق من الجلسة…</p> : null}
          {props.authError || accessError ? <p className="launcher-error" role="alert">{accessError || props.authError}</p> : null}
        </div>
      ) : null}

      <section className="core-launcher-layout" aria-label="المحتوى المميز">
        <SponsoredDisplay creative={props.sponsored?.[0]} />
      </section>

      <CoreReelsStrip
        onOpen={(reels, index) => {
          initialReelIndexRef.current = index;
          setActiveReelIndex(index);
          setActiveReels(reels);
        }}
        onOpenAll={() => props.onNavigate("/reels/")}
      />

      <SubscribedArtisansStrip onOpen={setSelectedSubscribedArtisan} onOpenAll={() => props.onNavigate("/customer/")} />
      <JobsOpportunitiesStrip onOpenAll={() => setJobsDirectoryOpen(true)} />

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

      {activeReel ? createPortal((
        <div
          className="core-reels-viewer"
          role="dialog"
          aria-modal="true"
          aria-label="مشاهدة Reels"
          onClick={event => { if (event.target === event.currentTarget) setActiveReels([]); }}
        >
          <section className="core-reels-viewer-panel" dir="rtl">
            <header className="core-reels-viewer-header">
              <span className="core-reels-viewer-brand"><AmalBrandMark size={20} /> أمال <b>REELS</b></span>
              <span className="core-reels-viewer-count" aria-live="polite">{activeReelIndex + 1} / {activeReels.length}</span>
              <button type="button" className="core-reels-viewer-close" autoFocus onClick={() => setActiveReels([])} aria-label="إغلاق المشاهدة">×</button>
            </header>
            <div
              className="core-reels-viewer-stage"
              ref={reelsStageRef}
              onScroll={event => {
                const stage = event.currentTarget;
                if (stage.clientHeight > 0) {
                  const nextIndex = Math.max(0, Math.min(activeReels.length - 1, Math.round(stage.scrollTop / stage.clientHeight)));
                  setActiveReelIndex(current => current === nextIndex ? current : nextIndex);
                }
              }}
              aria-label="مقاطع Reels، مرر للأعلى للمقطع التالي"
            >
              {activeReels.map((reel, index) => {
                const mediaUrl = resolveReelMediaUrl(reel.media_url);
                const posterUrl = resolveReelMediaUrl(reel.poster_url);
                const title = reel.caption?.trim() || (reel.publisher_type === "artisan" ? "عمل حرفي جديد" : "مقطع من مجتمع أمال");
                return (
                  <article className="core-reels-viewer-slide" key={reel.reel_id} aria-label={`المقطع ${index + 1} من ${activeReels.length}`}>
                    {mediaUrl ? (
                      <Suspense fallback={<p className="core-reels-viewer-loading" role="status">جارٍ تحميل الفيديو…</p>}>
                        <ReelVideo
                          src={mediaUrl}
                          reelId={reel.reel_id}
                          poster={posterUrl}
                          title={title}
                          activeVideoRef={activeVideoRef}
                          preloadHint={index === activeReelIndex || index === activeReelIndex + 1 ? "auto" : index === activeReelIndex - 1 ? "metadata" : "none"}
                          onPlay={() => {}}
                          loop={false}
                          onEnded={() => {
                            const stage = reelsStageRef.current;
                            const nextIndex = index + 1;
                            if (stage && nextIndex < activeReels.length) {
                              stage.scrollTo({ top: nextIndex * stage.clientHeight, behavior: "smooth" });
                            }
                          }}
                        />
                      </Suspense>
                    ) : (
                      <div className="core-reels-viewer-unavailable">
                        {posterUrl ? <img src={posterUrl} alt="" /> : <span aria-hidden="true">أ</span>}
                        <p>الفيديو غير متاح حالياً.</p>
                      </div>
                    )}
                    <p className="core-reels-viewer-caption">{title}</p>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      ), document.body) : null}

      {jobsDirectoryOpen ? <JobsDirectoryDialog onClose={() => setJobsDirectoryOpen(false)} /> : null}

      {selectedSubscribedArtisan ? (
        <ArtisanProfileDialog
          artisan={selectedSubscribedArtisan}
          onClose={() => setSelectedSubscribedArtisan(null)}
          onRequest={() => { setSelectedSubscribedArtisan(null); openApp(appEntries.find(entry => entry.id === "customer") ?? appEntries[0]); }}
        />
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
