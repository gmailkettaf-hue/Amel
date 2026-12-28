import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, isStaleSessionRequest, restoreSession, type AmalSession } from "@amal/ui";

type Artisan = { user_id: string; display_name: string; bio: string | null; commune: string; years_experience: number; is_available: number; is_showcase: number };
type Offering = { offering_id: string; title: string; description: string | null; price_min: number | null; price_max: number | null; price_type: string };
type PortfolioItem = { id: string; artisan_id: string; media_type: "image" | "video"; media_url: string; position: number; like_count: number; comment_count: number };
type PortfolioComment = { id: string; user_id: string; display_name: string; body: string; created_at: number };

export default function ArtisanProfilePage() {
  const { artisanId = "" } = useParams();
  const [artisan, setArtisan] = useState<Artisan | null>(null);
  const [offerings, setOfferings] = useState<Offering[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);
  const [likedItemIds, setLikedItemIds] = useState<string[]>([]);
  const [followersCount, setFollowersCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [comments, setComments] = useState<Record<string, PortfolioComment[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [session, setSession] = useState<AmalSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void (async () => {
      try {
        const currentSession = await restoreSession().catch(() => null);
        if (!active) return;
        setSession(currentSession);
        const [profile, gallery, followers] = await Promise.all([
          api<{ artisan: Artisan; offerings: Offering[] }>(`/api/v1/artisans/${encodeURIComponent(artisanId)}/profile`),
          api<{ items: PortfolioItem[] }>(`/api/v1/artisans/${encodeURIComponent(artisanId)}/portfolio`).catch(() => ({ items: [] })),
          api<{ count: number }>(`/api/v1/reels/followers/artisan/${encodeURIComponent(artisanId)}/count`).catch(() => ({ count: 0 })),
        ]);
        if (!active) return;
        setArtisan(profile.artisan);
        setOfferings(profile.offerings ?? []);
        setPortfolio(gallery.items ?? []);
        setFollowersCount(followers.count ?? 0);
        if (currentSession) {
          try {
            const [likes, following] = await Promise.all([
              api<{ itemIds: string[] }>("/api/v1/artisans/portfolio/likes/me"),
              api<{ items: { publisher_type: string; publisher_id: string }[] }>("/api/v1/reels/following"),
            ]);
            if (active) {
              setLikedItemIds(likes.itemIds ?? []);
              setIsFollowing((following.items ?? []).some(item => item.publisher_type === "artisan" && item.publisher_id === artisanId));
            }
          } catch (error) {
            if (active && !isStaleSessionRequest(error)) setError(error instanceof Error ? error.message : "تعذر تحميل إعجاباتك");
          }
        }
      } catch (error) {
        if (active && !isStaleSessionRequest(error)) setError(error instanceof Error ? error.message : "تعذر تحميل ملف الحرفي");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [artisanId]);

  async function loadComments(id: string) {
    try {
      const result = await api<{ comments: PortfolioComment[] }>(`/api/v1/artisans/portfolio/${encodeURIComponent(id)}/comments`);
      setComments(current => ({ ...current, [id]: result.comments ?? [] }));
    } catch (e) {
      if (!isStaleSessionRequest(e)) setError(e instanceof Error ? e.message : "تعذر تحميل التعليقات");
    }
  }

  async function toggleFollow() {
    if (!session) { setNotice("سجّل الدخول أولاً لمتابعة الحرفي."); return; }
    if (!session.user.roles.includes("customer")) { setNotice("المتابعة متاحة من حساب الزبون."); return; }
    setBusy(true); setError("");
    try {
      await api(`/api/v1/reels/follow/artisan/${encodeURIComponent(artisanId)}`, { method: isFollowing ? "DELETE" : "POST", ...(!isFollowing ? { body: "{}" } : {}) });
      setIsFollowing(current => !current);
      setFollowersCount(current => Math.max(0, current + (isFollowing ? -1 : 1)));
    } catch (e) {
      if (!isStaleSessionRequest(e)) setError(e instanceof Error ? e.message : "تعذرت متابعة الحرفي");
    } finally { setBusy(false); }
  }

  async function toggleLike(item: PortfolioItem) {
    if (!session) { setNotice("سجّل الدخول أولاً للإعجاب بالأعمال والتعليق عليها."); return; }
    setBusy(true); setError("");
    const wasLiked = likedItemIds.includes(item.id);
    try {
      const result = await api<{ changed: boolean }>(`/api/v1/artisans/portfolio/${encodeURIComponent(item.id)}/like`, { method: wasLiked ? "DELETE" : "POST", ...(wasLiked ? {} : { body: "{}" }) });
      if (result.changed) {
        setLikedItemIds(current => wasLiked ? current.filter(id => id !== item.id) : [...current, item.id]);
        setPortfolio(current => current.map(entry => entry.id === item.id ? { ...entry, like_count: Math.max(0, entry.like_count + (wasLiked ? -1 : 1)) } : entry));
      }
    } catch (e) {
      if (!isStaleSessionRequest(e)) setError(e instanceof Error ? e.message : "تعذر تحديث الإعجاب");
    } finally { setBusy(false); }
  }

  async function addComment(item: PortfolioItem) {
    const body = (commentDrafts[item.id] ?? "").trim();
    if (!body) return;
    if (!session) { setNotice("سجّل الدخول أولاً للتعليق على الأعمال."); return; }
    setBusy(true); setError("");
    try {
      await api(`/api/v1/artisans/portfolio/${encodeURIComponent(item.id)}/comments`, { method: "POST", body: JSON.stringify({ body }) });
      setCommentDrafts(current => ({ ...current, [item.id]: "" }));
      setPortfolio(current => current.map(entry => entry.id === item.id ? { ...entry, comment_count: entry.comment_count + 1 } : entry));
      await loadComments(item.id);
    } catch (e) {
      if (!isStaleSessionRequest(e)) setError(e instanceof Error ? e.message : "تعذر نشر التعليق");
    } finally { setBusy(false); }
  }

  async function deleteComment(item: PortfolioItem, commentId: string) {
    setBusy(true); setError("");
    try {
      await api(`/api/v1/artisans/portfolio/comments/${encodeURIComponent(commentId)}`, { method: "DELETE" });
      setPortfolio(current => current.map(entry => entry.id === item.id ? { ...entry, comment_count: Math.max(0, entry.comment_count - 1) } : entry));
      await loadComments(item.id);
    } catch (e) {
      if (!isStaleSessionRequest(e)) setError(e instanceof Error ? e.message : "تعذر حذف التعليق");
    } finally { setBusy(false); }
  }

  async function contact() {
    setBusy(true); setError(""); setNotice("");
    try {
      const currentSession = session ?? await restoreSession();
      if (!currentSession) { setNotice("سجّل الدخول أولاً للتواصل مع الحرفي."); return; }
      if (!currentSession.user.roles.includes("customer")) { setNotice("يجب استخدام حساب زبون لبدء المحادثة."); return; }
      await api<{ id: string }>("/api/v1/conversations/direct", { method: "POST", body: JSON.stringify({ artisanId }) });
      setNotice("تم إنشاء المحادثة. افتح الرسائل من الصفحة الرئيسية لمتابعة التواصل.");
    } catch (e) {
      if (!isStaleSessionRequest(e)) setError(e instanceof Error ? e.message : "تعذر بدء المحادثة");
    } finally { setBusy(false); }
  }

  return <main className="amal artisan-public-page" dir="rtl">
    <header className="topbar"><Link className="brand" to="/">أمال<span>.</span></Link><nav><Link to="/">اكتشف الحرفيين</Link><a href="/#request">اطلب خدمة</a></nav><span className="location">سطيف، الجزائر</span></header>
    <div className="artisan-profile-shell">
      <Link className="ghost back-link" to="/">← العودة إلى الحرفيين</Link>
      {loading ? <div className="empty" role="status">جارٍ تحميل ملف الحرفي…</div> : error && !artisan ? <div className="error" role="alert">{error}</div> : !artisan ? <div className="empty">لم يتم العثور على ملف الحرفي.</div> : <>
        <section className="artisan-profile-hero">
          <div className="artisan-profile-avatar avatar-placeholder" aria-hidden="true"><svg className="avatar-placeholder-icon" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><circle cx="32" cy="21" r="12" fill="currentColor"/><path d="M10 57c1.8-13.2 10.2-20 22-20s20.2 6.8 22 20H10Z" fill="currentColor"/></svg></div>
          <div className="artisan-profile-heading"><span className="eyebrow">ملف حرفي معتمد</span><h1>{artisan.display_name}</h1><p>{artisan.commune} · {artisan.years_experience} سنوات خبرة</p><div className="artisan-profile-status">{artisan.is_available ? "متاح لاستقبال الطلبات" : "غير متاح حالياً"}</div><div className="artisan-social-summary"><span>{followersCount} متابع</span>{(!session || session.user.roles.includes("customer")) && session?.user.id !== artisan.user_id && <button type="button" className="ghost" disabled={busy} onClick={() => void toggleFollow()}>{isFollowing ? "إلغاء المتابعة" : "متابعة الحرفي"}</button>}</div></div>
          <button className="primary" type="button" disabled={busy} onClick={() => void contact()}>تواصل مع الحرفي مباشرة</button>
        </section>
        {notice && <p className="notice" role="status">{notice}{notice.includes("سجّل الدخول") && <> <Link to="/#account">الانتقال لتسجيل الدخول</Link></>}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <section className="artisan-profile-section"><span className="eyebrow">نبذة تعريفية</span><h2>عن الحرفي</h2><p className="artisan-bio">{artisan.bio || "لم يضف الحرفي نبذة تعريفية بعد."}</p></section>
        <section className="artisan-profile-section"><span className="eyebrow">الخدمات</span><h2>الخدمات والأسعار</h2>{offerings.length ? <div className="artisan-offerings">{offerings.map(item => <article className="artisan-offering" key={item.offering_id}><div><h3>{item.title}</h3>{item.description && <p>{item.description}</p>}</div><strong>{item.price_min != null ? (item.price_max != null && item.price_max !== item.price_min ? `${item.price_min} – ${item.price_max} دج` : `ابتداءً من ${item.price_min} دج`) : "السعر بالاتفاق"}</strong></article>)}</div> : <p className="muted">لا توجد خدمات منشورة حالياً.</p>}</section>
        {portfolio.length > 0 && <section className="artisan-profile-section artisan-portfolio"><span className="eyebrow">معرض الأعمال</span><h2>أعمال الحرفي</h2><p className="portfolio-count">{portfolio.filter(item => item.media_type === "image").length} صورة · {portfolio.filter(item => item.media_type === "video").length} فيديو</p>
          <div className="artisan-portfolio-grid">{portfolio.map(item => <article className="artisan-portfolio-card" key={item.id}>
            {item.media_type === "video" ? <video controls preload="metadata" playsInline src={item.media_url}>متصفحك لا يدعم تشغيل الفيديو.</video> : <a className="artisan-portfolio-item" href={item.media_url} target="_blank" rel="noreferrer"><img src={item.media_url} alt={`عمل للحرفي ${item.position}`} loading="lazy" decoding="async" /></a>}
            <div className="portfolio-actions"><button type="button" className={likedItemIds.includes(item.id) ? "ghost active" : "ghost"} disabled={busy} onClick={() => void toggleLike(item)}>{likedItemIds.includes(item.id) ? "أعجبني" : "إعجاب"} · {item.like_count}</button><button type="button" className="ghost" onClick={() => void loadComments(item.id)}>التعليقات · {item.comment_count}</button></div>
            {comments[item.id] && <div className="portfolio-comments"><div className="portfolio-comment-list">{comments[item.id].map(comment => <article className="portfolio-comment" key={comment.id}><div><b>{comment.display_name}</b><p>{comment.body}</p></div>{session?.user.id === comment.user_id && <button type="button" className="danger" disabled={busy} onClick={() => void deleteComment(item, comment.id)}>حذف</button>}</article>)}</div>{session ? <form onSubmit={event => { event.preventDefault(); void addComment(item); }}><input aria-label="اكتب تعليقاً" maxLength={1000} value={commentDrafts[item.id] ?? ""} onChange={event => setCommentDrafts(current => ({ ...current, [item.id]: event.target.value }))} placeholder="اكتب تعليقاً على العمل…" /><button type="submit" className="primary small" disabled={busy || !(commentDrafts[item.id] ?? "").trim()}>نشر</button></form> : <p className="muted">سجّل الدخول لإضافة تعليق.</p>}</div>}
          </article>)}</div>
        </section>}
      </>}
    </div>
    <footer>أمال © 2026 <span>من سطيف، لكل الجزائر.</span></footer>
  </main>;
}
