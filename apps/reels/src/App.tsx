import { useEffect, useRef, useState } from "react";

const MuxPlayer = "mux-player" as unknown as React.ComponentType<{ "playback-id": string; "aria-label"?: string; title?: string; controls?: boolean; playsinline?: boolean; onPlay?: () => void }>;
import { api, authenticate, isStaleSessionRequest, logout, restoreSession, type AmalSession } from "@amal/ui";

const coreAppUrl = ((import.meta.env as ImportMetaEnv & { VITE_CORE_APP_URL?: string }).VITE_CORE_APP_URL?.trim()) || (import.meta.env.DEV ? "http://localhost:5173/" : "https://amal-core.pages.dev/");

type Reel = {
  reel_id: string;
  publisher_id: string;
  publisher_type: string;
  media_asset_id: string;
  caption: string | null;
  published_at: number;
  like_count: number;
  view_count: number;
  comment_count: number;
  playback_id?: string | null;
};
type Comment = { id: string; user_id: string; body: string; created_at: number };
type LibraryReel = { id: string; caption: string | null; publication_state: string; distribution_state: string; created_at: number; is_free: number };

export default function App() {
  const [session, setSession] = useState<AmalSession | null>(null);
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [feed, setFeed] = useState<Reel[]>([]);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedLoadFailed, setFeedLoadFailed] = useState(false);
  const feedRequestRef = useRef(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const paginationCursorRef = useRef<string | null>(null);
  const viewedReels = useRef(new Set<string>());
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsLoadFailed, setCommentsLoadFailed] = useState(false);
  const commentsRequestRef = useRef(0);
  const libraryRequestRef = useRef(0);
  const followingRequestRef = useRef(0);
  const sessionActionRef = useRef(0);
  const [likedReels, setLikedReels] = useState<Record<string, boolean>>({});
  const [followedPublishers, setFollowedPublishers] = useState<Record<string, boolean>>({});
  const [active, setActive] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const loginDialogRef = useRef<HTMLElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [tab, setTab] = useState<"feed" | "library">("feed");
  const [library, setLibrary] = useState<LibraryReel[]>([]);
  const [selectedVideo, setSelectedVideo] = useState<File | null>(null);
  const [uploadCaption, setUploadCaption] = useState("");
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");

  async function loadFollowing() {
    const requestId = ++followingRequestRef.current;
    try {
      const result = await api<{ items: Array<{ publisher_type: string; publisher_id: string }> }>("/api/v1/reels/following");
      if (requestId !== followingRequestRef.current) return;
      const following: Record<string, boolean> = {};
      for (const item of result.items) following[`${item.publisher_type}:${item.publisher_id}`] = true;
      setFollowedPublishers(following);
    } catch (error) { if (isStaleSessionRequest(error)) return;
      if (requestId === followingRequestRef.current) setFollowedPublishers({});
    }
  }

  async function loadFeed(cursor?: string) {
    const requestId = cursor ? feedRequestRef.current : ++feedRequestRef.current;
    if (!cursor) setFeedLoading(true);
    try {
      const query = new URLSearchParams({ limit: "20", ...(cursor ? { cursor } : {}) });
      const result = await api<{ items: Reel[]; nextCursor: string | null }>(`/api/v1/reels/feed?${query.toString()}`);
      if (requestId !== feedRequestRef.current) return;
      setFeed(current => cursor ? [...current, ...result.items] : result.items);
      setNextCursor(result.nextCursor);
      if (!cursor) setFeedLoadFailed(false);
      setError("");
    } catch (cause) { if (isStaleSessionRequest(cause)) return;
      if (requestId !== feedRequestRef.current) return;
      if (!cursor) setFeedLoadFailed(true);
      setError(cause instanceof Error ? cause.message : "تعذر تحميل الموجز");
    } finally {
      if (!cursor && requestId === feedRequestRef.current) setFeedLoading(false);
    }
  }

  useEffect(() => {
    if (!showLogin) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const dialog = loginDialogRef.current;
    const focusable = dialog?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])');
    focusable?.[0]?.focus();

    function handleDialogKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setShowLogin(false);
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const elements = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'));
      if (!elements.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleDialogKeyDown);
    return () => {
      document.removeEventListener("keydown", handleDialogKeyDown);
      document.body.style.overflow = previousBodyOverflow;
      if (previousFocusRef.current?.isConnected) previousFocusRef.current.focus();
      previousFocusRef.current = null;
    };
  }, [showLogin]);

  useEffect(() => {
    void loadFeed();
    void restoreSession().then((current) => {
      if (current) { setSession(current); void loadFollowing(); }
    }).catch(() => undefined);
  }, []);

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const current = await authenticate("/api/v1/accounts/login", { ...(phone.includes("@") ? { email: phone.trim().toLowerCase() } : { phone: phone.trim() }), password });
      sessionActionRef.current += 1;
      setSession(current);
      void loadFollowing();
      setShowLogin(false);
      if (tab === "library") await loadLibrary(current);
    } catch (cause) { if (isStaleSessionRequest(cause)) return;
      setError(cause instanceof Error ? cause.message : "تعذر تسجيل الدخول");
    } finally {
      setBusy(false);
    }
  }

  async function loadComments(id: string) {
    const requestId = ++commentsRequestRef.current;
    setCommentsLoading(true);
    setCommentsLoadFailed(false);
    setComments([]);
    try {
      const result = await api<{ comments: Comment[] }>(`/api/v1/reels/${id}/comments`);
      if (requestId === commentsRequestRef.current) setComments(result.comments);
    } catch (cause) { if (isStaleSessionRequest(cause)) return;
      if (requestId === commentsRequestRef.current) {
        setCommentsLoadFailed(true);
        setError(cause instanceof Error ? cause.message : "تعذر تحميل التعليقات");
      }
    } finally {
      if (requestId === commentsRequestRef.current) setCommentsLoading(false);
    }
  }

  async function openComments(id: string) {
    if (active === id) {
      commentsRequestRef.current += 1;
      setCommentsLoading(false);
      setActive("");
      return;
    }
    setActive(id);
    await loadComments(id);
  }

  async function like(id: string) {
    if (!session) { setShowLogin(true); return; }
    const actionVersion = sessionActionRef.current;
    const currentlyLiked = Boolean(likedReels[id]);
    try {
      if (currentlyLiked) {
        const result = await api<{ changed: boolean }>(`/api/v1/reels/${id}/like`, { method: "DELETE" });
        if (actionVersion !== sessionActionRef.current) return;
        setLikedReels(current => ({ ...current, [id]: false }));
        if (result.changed) setFeed(items => items.map(item => item.reel_id === id ? { ...item, like_count: Math.max(0, item.like_count - 1) } : item));
      } else {
        const result = await api<{ liked: boolean; changed: boolean }>(`/api/v1/reels/${id}/like`, { method: "POST" });
        if (actionVersion !== sessionActionRef.current) return;
        setLikedReels(current => ({ ...current, [id]: result.liked }));
        if (result.changed) setFeed(items => items.map(item => item.reel_id === id ? { ...item, like_count: item.like_count + 1 } : item));
      }
    } catch (cause) { if (isStaleSessionRequest(cause)) return;
      if (actionVersion === sessionActionRef.current) setError(cause instanceof Error ? cause.message : "تعذر تسجيل الإعجاب");
    }
  }

  async function toggleFollow(type: string, publisherId: string) {
    if (!session) { setShowLogin(true); return; }
    const actionVersion = sessionActionRef.current;
    const key = `${type}:${publisherId}`;
    const currentlyFollowing = Boolean(followedPublishers[key]);
    try {
      const result = await api<{ following: boolean }>(`/api/v1/reels/follow/${type}/${publisherId}`, {
        method: currentlyFollowing ? "DELETE" : "POST",
      });
      if (actionVersion !== sessionActionRef.current) return;
      setFollowedPublishers(current => ({ ...current, [key]: result.following }));
    } catch (cause) { if (isStaleSessionRequest(cause)) return;
      if (actionVersion === sessionActionRef.current) setError(cause instanceof Error ? cause.message : "تعذر تحديث المتابعة");
    }
  }

  async function comment(event: React.FormEvent) {
    event.preventDefault();
    if (!session) { setShowLogin(true); return; }
    const targetReelId = active;
    const actionVersion = sessionActionRef.current;
    const requestVersion = commentsRequestRef.current;
    const commentToSend = body.trim();
    if (!targetReelId || !commentToSend) return;
    try {
      await api(`/api/v1/reels/${targetReelId}/comments`, {
        method: "POST",
        body: JSON.stringify({ body: commentToSend }),
      });
      if (actionVersion !== sessionActionRef.current) return;
      if (requestVersion === commentsRequestRef.current) {
        setBody(current => current === body ? "" : current);
        await loadComments(targetReelId);
      }
      await loadFeed();
    } catch (cause) { if (isStaleSessionRequest(cause)) return;
      if (actionVersion === sessionActionRef.current && requestVersion === commentsRequestRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر نشر التعليق");
      }
    }
  }

  async function loadLibrary(currentSession: AmalSession | null = session) {
    const requestId = ++libraryRequestRef.current;
    if (!currentSession) { setShowLogin(true); return; }
    if (!currentSession.user.roles.some(role => ["artisan", "admin", "super_admin"].includes(role))) {
      setLibrary([]);
      setError("مكتبة Reels متاحة للحرفي والمالك والإدارة.");
      return;
    }
    try {
      const result = await api<{ items: LibraryReel[] }>("/api/v1/reels/me/library");
      if (requestId === libraryRequestRef.current) setLibrary(result.items);
    } catch (cause) { if (isStaleSessionRequest(cause)) return;
      if (requestId === libraryRequestRef.current) setError(cause instanceof Error ? cause.message : "تعذر تحميل المكتبة");
    }
  }

  async function submitReel(id: string) {
    const actionVersion = sessionActionRef.current;
    setUploadBusy(true);
    setError("");
    setUploadStatus("جارٍ إرسال المقطع إلى المراجعة…");
    try {
      await api(`/api/v1/reels/${id}/submit`, { method: "POST" });
      if (actionVersion !== sessionActionRef.current) return;
      setUploadStatus("تم إرسال المقطع للمراجعة الإدارية.");
      await loadLibrary();
    } catch (cause) { if (isStaleSessionRequest(cause)) return;
      if (actionVersion === sessionActionRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر إرسال المقطع للمراجعة");
        setUploadStatus("");
      }
    } finally {
      if (actionVersion === sessionActionRef.current) setUploadBusy(false);
    }
  }

  const canPublish = Boolean(session?.user.roles.some(role => ["artisan", "admin", "super_admin"].includes(role)));

  async function uploadVideo(event: React.FormEvent) {
    event.preventDefault();
    if (!session) { setShowLogin(true); return; }
    if (!selectedVideo) return;
    const actionVersion = sessionActionRef.current;
    setUploadBusy(true);
    setUploadStatus("جارٍ تجهيز مساحة الرفع…");
    setError("");
    try {
      const created = await api<{ mediaAssetId: string; uploadUrl: string }>("/api/v1/reels/uploads", { method: "POST" });
      if (actionVersion !== sessionActionRef.current) return;
      setUploadStatus("جارٍ رفع الفيديو إلى Mux…");
      const sent = await fetch(created.uploadUrl, {
        method: "PUT",
        body: selectedVideo,
        headers: { "content-type": selectedVideo.type || "video/mp4" },
      });
      if (actionVersion !== sessionActionRef.current) return;
      if (!sent.ok) throw new Error("فشل رفع الفيديو إلى خدمة Mux");
      let ready = false;
      for (let attempt = 0; attempt < 90; attempt += 1) {
        setUploadStatus("تم الرفع؛ يجري تجهيز الفيديو للعرض…");
        await new Promise(resolve => window.setTimeout(resolve, 3000));
        if (actionVersion !== sessionActionRef.current) return;
        const status = await api<{ status: string; error?: string | null }>(`/api/v1/reels/uploads/${created.mediaAssetId}/status`);
        if (actionVersion !== sessionActionRef.current) return;
        if (status.status === "ready") { ready = true; break; }
        if (status.status === "errored" || status.status === "cancelled" || status.status === "timed_out") {
          throw new Error(status.error || "تعذرت معالجة الفيديو");
        }
      }
      if (!ready) throw new Error("استغرق تجهيز الفيديو وقتاً أطول من المتوقع. أعد فتح المكتبة للتحقق من حالته.");
      await api("/api/v1/reels/drafts", {
        method: "POST",
        body: JSON.stringify({ mediaAssetId: created.mediaAssetId, caption: uploadCaption.trim() || null }),
      });
      if (actionVersion !== sessionActionRef.current) return;
      setSelectedVideo(null);
      setUploadCaption("");
      setUploadStatus("اكتمل رفع الفيديو وحُفظ كمسودة للمراجعة.");
      await loadLibrary();
    } catch (cause) { if (isStaleSessionRequest(cause)) return;
      if (actionVersion === sessionActionRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر رفع الفيديو");
        setUploadStatus("");
      }
    } finally {
      if (actionVersion === sessionActionRef.current) setUploadBusy(false);
    }
  }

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
          <button type="button" className="account-button" onClick={async () => { sessionActionRef.current += 1; libraryRequestRef.current += 1; followingRequestRef.current += 1; commentsRequestRef.current += 1; setCommentsLoading(false); await logout(); setSession(null); setUploadBusy(false); setFollowedPublishers({}); setLikedReels({}); setLibrary([]); setBody(""); setPhone(""); setPassword(""); setSelectedVideo(null); setUploadCaption(""); setUploadStatus(""); setTab("feed"); }}>تسجيل الخروج</button>
        ) : (
          <button type="button" className="account-button" onClick={() => setShowLogin(true)} aria-haspopup="dialog">دخول الحساب</button>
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
        <div><span className="eyebrow">AMAL COMMUNITY</span><h2>{tab === "feed" ? "اكتشف الأعمال" : "مكتبتي"}</h2></div>
        <span className="public-note"><i /> مشاهدة عامة</span>
      </div>

      {error && <p className="error-banner" role="alert">{error}</p>}

      {tab === "feed" ? (
        <section className="feed" aria-label="مقاطع أمال">
          {feed.map((reel, index) => (
            <article className="reel-card" key={reel.reel_id}>
              <div className="reel-media">
                <>{reel.playback_id ? <MuxPlayer playback-id={reel.playback_id} title={reel.caption?.trim() || "مقطع من مجتمع أمال"} aria-label={reel.caption?.trim() || "مقطع فيديو من مجتمع أمال"} controls playsinline onPlay={() => {
                  if (session && !viewedReels.current.has(reel.reel_id)) {
                    viewedReels.current.add(reel.reel_id);
                    void api<{ recorded: boolean }>(`/api/v1/reels/${reel.reel_id}/view`, { method: "POST" }).then(result => {
                      if (result.recorded) setFeed(items => items.map(item => item.reel_id === reel.reel_id ? { ...item, view_count: item.view_count + 1 } : item));
                    }).catch(() => viewedReels.current.delete(reel.reel_id));
                  }
                }} /> : <><div className="media-decoration" aria-hidden="true"><span>أ</span><i /><b /></div><div className="media-status"><span className="status-icon">▶</span><strong>الفيديو قيد التجهيز</strong><small>سيظهر بعد اكتمال معالجة الوسائط.</small></div></>}</>
                <span className="media-index">REEL · {String(index + 1).padStart(2, "0")}</span>
              </div>
              <div className="reel-info">
                <div className="publisher"><span className="publisher-avatar">{reel.publisher_type === "artisan" ? "ح" : "أ"}</span><div><strong>{reel.publisher_type === "artisan" ? "حرفي على أمال" : "مجتمع أمال"}</strong><small>محتوى منشور</small></div><button type="button" className="follow-button" aria-label={followedPublishers[`${reel.publisher_type}:${reel.publisher_id}`] ? "إلغاء متابعة الناشر" : "متابعة الناشر"} onClick={() => void toggleFollow(reel.publisher_type, reel.publisher_id)}>{followedPublishers[`${reel.publisher_type}:${reel.publisher_id}`] ? "إلغاء المتابعة" : "متابعة"}</button></div>
                {reel.caption && <p className="caption">{reel.caption}</p>}
                <div className="reel-actions">
                  <button type="button" onClick={() => void like(reel.reel_id)} aria-label="تسجيل الإعجاب" aria-pressed={Boolean(likedReels[reel.reel_id])}>{likedReels[reel.reel_id] ? "♥" : "♡"} <span>{reel.like_count}</span></button>
                  <button type="button" onClick={() => void openComments(reel.reel_id)} aria-expanded={active === reel.reel_id} aria-label={`التعليقات، ${reel.comment_count}`}>التعليقات <span>{reel.comment_count}</span></button>
                  <span className="views">{reel.view_count} مشاهدة</span>
                </div>
                {active === reel.reel_id && (
                  <div className="comments">
                    {commentsLoading ? <p className="no-comments" role="status" aria-live="polite">جارٍ تحميل التعليقات…</p> :
                      commentsLoadFailed ? <div role="alert"><p className="no-comments">تعذر تحميل التعليقات.</p><button type="button" onClick={() => void loadComments(reel.reel_id)}>إعادة المحاولة</button></div> :
                      comments.length ? comments.map((item) => <p key={item.id}><b>مستخدم أمال</b>{item.body}</p>) : <p className="no-comments">لا توجد تعليقات بعد.</p>}
                    <form onSubmit={comment}><input aria-label="اكتب تعليقاً" value={body} onChange={(event) => setBody(event.target.value)} placeholder={session ? "اكتب تعليقاً…" : "سجّل الدخول للتعليق"} maxLength={1000} /><button type="submit" disabled={!body.trim() || commentsLoading || commentsLoadFailed}>نشر</button></form>
                  </div>
                )}
              </div>
            </article>
          ))}
          {feedLoading && !feed.length && <div className="empty-state" role="status" aria-live="polite"><span>…</span><h3>جارٍ تحميل المقاطع</h3><p>نجهّز لك أحدث الأعمال المنشورة.</p></div>}
          {!feedLoading && feedLoadFailed && !feed.length && <div className="empty-state" role="alert"><h3>تعذر تحميل المقاطع</h3><p>تحقق من اتصالك ثم حاول مجدداً.</p><button type="button" onClick={() => void loadFeed()}>إعادة المحاولة</button></div>}
          {!feedLoading && !feedLoadFailed && !feed.length && <div className="empty-state"><span>✳</span><h3>البداية من هنا</h3><p>لا توجد مقاطع منشورة حالياً. ستظهر الأعمال المعتمدة هنا.</p></div>}
          {nextCursor && <div className="feed-more"><button type="button" disabled={loadingMore} onClick={async () => { if (paginationCursorRef.current === nextCursor) return; const cursor = nextCursor; paginationCursorRef.current = cursor; setLoadingMore(true); try { await loadFeed(cursor); } finally { if (paginationCursorRef.current === cursor) { paginationCursorRef.current = null; setLoadingMore(false); } } }}>{loadingMore ? "جارٍ التحميل…" : "عرض المزيد"}</button></div>}
        </section>
      ) : (
        <section className="library">
          {session && canPublish && <form className="upload-panel" onSubmit={uploadVideo}>
            <h3>رفع فيديو جديد إلى Reels</h3>
            <label>ملف الفيديو<input type="file" accept="video/*" required disabled={uploadBusy} onChange={event => setSelectedVideo(event.target.files?.[0] ?? null)} /></label>
            <label>وصف المقطع<input value={uploadCaption} maxLength={2200} disabled={uploadBusy} onChange={event => setUploadCaption(event.target.value)} placeholder="اكتب وصفاً للمقطع (اختياري)" /></label>
            <button type="submit" disabled={uploadBusy || !selectedVideo}>{uploadBusy ? "جارٍ الرفع والمعالجة…" : "رفع الفيديو وحفظه كمسودة"}</button>
            {uploadStatus && <p role="status">{uploadStatus}</p>}
          </form>}
          {!session ? <div className="empty-state"><h3>مكتبتك في أمال</h3><p>سجّل الدخول للوصول إلى مقاطعك ومسوداتك.</p><button type="button" onClick={() => setShowLogin(true)} aria-haspopup="dialog">تسجيل الدخول</button></div> :
            canPublish ? library.length ? library.map((item, index) => <article className="library-item" key={item.id ?? index}><div><strong>{item.caption || "مقطع دون وصف"}</strong><small>الحالة: {item.publication_state} · التوزيع: {item.distribution_state}</small></div><span>{item.is_free ? "مجاني" : "مدفوع"}</span>{(item.publication_state === "draft" || item.publication_state === "processing") && <button type="button" disabled={uploadBusy} onClick={() => void submitReel(item.id)}>إرسال للمراجعة</button>}</article>) : <div className="empty-state"><h3>مكتبتك جاهزة لاستقبال أعمالك</h3><p>لا توجد مقاطع في المكتبة بعد. يمكنك رفع أول فيديو من النموذج أعلاه.</p></div> :
              <div className="empty-state"><h3>مساحة النشر والإدارة</h3><p>يمكن لحساب المالك والإدارة إدارة مقاطع الحساب نفسه، دون الحاجة إلى حساب حرفي.</p></div>}
        </section>
      )}

      <footer><a href={coreAppUrl}>أمال CORE</a><span>مساحة مستقلة لاكتشاف المهارات والأعمال</span><b>AMAL · REELS</b></footer>

      {showLogin && (
        <div className="modal-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setShowLogin(false); }}>
          <section ref={loginDialogRef} className="login-modal" role="dialog" aria-modal="true" aria-labelledby="login-title" tabIndex={-1}>
            <button type="button" className="modal-close" onClick={() => setShowLogin(false)} aria-label="إغلاق">×</button>
            <span className="eyebrow">حساب أمال</span><h2 id="login-title">تابع التفاعل مع المجتمع</h2>
            <p>المشاهدة عامة. سجّل الدخول للإعجاب والتعليق والوصول إلى مكتبتك.</p>
            <form onSubmit={signIn}>
              <label>رقم الهاتف أو البريد الإلكتروني<input value={phone} onChange={(event) => setPhone(event.target.value)} required autoComplete="username" /></label>
              <label>كلمة المرور<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required autoComplete="current-password" /></label>
              <button type="submit" className="submit-login" disabled={busy}>{busy ? "جارٍ الدخول…" : "تسجيل الدخول"}</button>
            </form>
            {error && <p className="modal-error" role="alert">{error}</p>}
          </section>
        </div>
      )}
    </main>
  );
}
