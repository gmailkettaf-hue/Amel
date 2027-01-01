import { getCoreAppUrl, logout } from "@amal/ui";
import ReelFeed from "./components/ReelFeed";
import ReelLibrary from "./components/ReelLibrary";
import { useReelsDashboard } from "./useReelsDashboard";

const coreAppUrl = getCoreAppUrl("core");

export default function App() {
  const { session, sessionLoading, setSession, feed, sponsoredAds, feedLoading, feedLoadFailed, nextCursor, loadingMore, comments, commentsLoading, setCommentsLoading, commentsLoadFailed, commentsRequestRef, libraryRequestRef, followingRequestRef, sessionActionRef, likedReels, setLikedReels, followedPublishers, setFollowedPublishers, active, body, setBody, error, setError, showLogin, setShowLogin, loginDialogRef, tab, setTab, library, setLibrary, selectedVideo, setSelectedVideo, uploadCaption, setUploadCaption, uploadBusy, setUploadBusy, uploadProgress, uploadStatus, setUploadStatus, loadFeed, loadComments, openComments, like, toggleFollow, comment, loadLibrary, submitReel, deleteReel, recordReelView, loadMoreFeed, canPublish, uploadVideo } = useReelsDashboard();
  return (
    <main className="reels-app" dir="rtl">
      <header className="topbar">
        <a className="brand" href={coreAppUrl} aria-label="العودة إلى أمال">
          <span className="brand-mark">أ</span>
          <span>أمال <b>REELS</b></span>
        </a>
        <nav aria-label="التنقل الرئيسي">
          <button type="button" className={tab === "feed" ? "nav-active" : ""} aria-pressed={tab === "feed"} onClick={() => { setTab("feed"); void loadFeed(); }}>اكتشف</button>
          <button type="button" className={tab === "library" ? "nav-active" : ""} aria-pressed={tab === "library"} onClick={() => { setTab("library"); void loadLibrary(); }}>مكتبتي</button>
        </nav>
        {session ? (
          <button type="button" className="account-button" onClick={async () => { sessionActionRef.current += 1; libraryRequestRef.current += 1; followingRequestRef.current += 1; commentsRequestRef.current += 1; setCommentsLoading(false); await logout(); setSession(null); setError(""); setUploadBusy(false); setFollowedPublishers({}); setLikedReels({}); setLibrary([]); setBody("");  setSelectedVideo(null); setUploadCaption(""); setUploadStatus(""); setTab("feed"); }}>تسجيل الخروج</button>
        ) : (
          <button type="button" className="account-button" disabled={sessionLoading} onClick={() => setShowLogin(true)} aria-haspopup="dialog">
            {sessionLoading ? "جارٍ استعادة الجلسة…" : "دخول الحساب"}
          </button>
        )}
      </header>

      <section className="intro">
        <div className="intro-copy">
          <span className="eyebrow">قصص ومهارات من مجتمع أمال</span>
          <h1>شاهد المهارة.<br /><em>اكتشف من يصنعها.</em></h1>
          <p>اكتشف أعمال الحرفيين ومقاطع الفيديو المنشورة. المشاهدة متاحة للجميع، والتفاعل بحساب أمال.</p>
        </div>
        <div className="intro-art" aria-hidden="true">
          <span className="art-orbit orbit-a" />
          <span className="art-orbit orbit-b" />
          <span className="art-core">أ</span>
          <span className="art-caption">MADE WITH SKILL</span>
        </div>
      </section>

      <div className="feed-heading">
        <div><span className="eyebrow">AMAL REELS</span><h2>{tab === "feed" ? "اكتشف الأعمال" : "مكتبتي"}</h2></div>
        <span className="public-note"><i /> مشاهدة عامة</span>
      </div>

      {error && <p className="error-banner" role="alert">{error}</p>}

      {tab === "feed" ? (
        <ReelFeed
          feed={feed}
          sponsoredAds={sponsoredAds}
          feedLoading={feedLoading}
          feedLoadFailed={feedLoadFailed}
          nextCursor={nextCursor}
          loadingMore={loadingMore}
          active={active}
          comments={comments}
          commentsLoading={commentsLoading}
          commentsLoadFailed={commentsLoadFailed}
          likedReels={likedReels}
          followedPublishers={followedPublishers}
          isAuthenticated={Boolean(session)}
          sessionLoading={sessionLoading}
          body={body}
          onView={recordReelView}
          onLike={id => void like(id)}
          onToggleFollow={(type, publisherId) => void toggleFollow(type, publisherId)}
          onOpenComments={id => void openComments(id)}
          onRetryComments={id => void loadComments(id)}
          onComment={comment}
          onBodyChange={setBody}
          onRetryFeed={() => void loadFeed()}
          onLoadMore={() => { void loadMoreFeed(); }}
        />
      ) : (
        <ReelLibrary
          isAuthenticated={Boolean(session)}
          sessionLoading={sessionLoading}
          canPublish={canPublish}
          isAdmin={Boolean(session?.user.roles.some(role => role === "admin" || role === "super_admin"))}
          library={library}
          uploadBusy={uploadBusy}
          uploadProgress={uploadProgress}
          selectedVideo={selectedVideo}
          uploadCaption={uploadCaption}
          uploadStatus={uploadStatus}
          onLogin={() => setShowLogin(true)}
          onUpload={uploadVideo}
          onVideoChange={setSelectedVideo}
          onCaptionChange={setUploadCaption}
          onSubmitReel={id => void submitReel(id)}
          onDeleteReel={id => void deleteReel(id)}
        />
      )}

      <footer><a href={coreAppUrl}>أمال CORE</a><span>مساحة الفيديو لاكتشاف المهارات والأعمال داخل أمال</span><b>AMAL · REELS</b></footer>

      {showLogin && (
        <div className="modal-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setShowLogin(false); }}>
          <section ref={loginDialogRef} className="login-modal" role="dialog" aria-modal="true" aria-labelledby="login-title" tabIndex={-1}>
            <button type="button" className="modal-close" onClick={() => setShowLogin(false)} aria-label="إغلاق">×</button>
            <span className="eyebrow">حساب أمال</span><h2 id="login-title">تابع التفاعل مع المجتمع</h2>
            <p>المشاهدة عامة. سجّل الدخول للإعجاب والتعليق والوصول إلى مكتبتك.</p>
            <a className="primary" href={`${coreAppUrl}?returnTo=${encodeURIComponent(window.location.href)}`}>المتابعة إلى تسجيل الدخول في Core</a>
            {error && <p className="modal-error" role="alert">{error}</p>}
          </section>
        </div>
      )}
    </main>
  );
}
