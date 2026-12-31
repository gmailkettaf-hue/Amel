import { safeMediaUrl } from "@amal/ui";
import { Link, useParams } from "react-router-dom";
import { useArtisanPublicProfile } from "./useArtisanPublicProfile";

export default function ArtisanProfilePage() {
  const { artisanId = "" } = useParams();
  const {
    artisan,offerings,portfolio,likedItemIds,followersCount,isFollowing,comments,commentDrafts,session,loading,busy,error,notice,
    setCommentDrafts,loadComments,toggleFollow,toggleLike,addComment,deleteComment,contact,
  } = useArtisanPublicProfile(artisanId);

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
          <div className="artisan-portfolio-grid">{portfolio.map(item => {
            const mediaUrl = safeMediaUrl(item.media_url);
            return <article className="artisan-portfolio-card" key={item.id}>
            {mediaUrl ? (
              item.media_type === "video" ? (
                <video controls preload="metadata" playsInline src={mediaUrl}>متصفحك لا يدعم تشغيل الفيديو.</video>
              ) : (
                <a className="artisan-portfolio-item" href={mediaUrl} target="_blank" rel="noopener noreferrer">
                  <img src={mediaUrl} alt={`عمل للحرفي ${item.position}`} loading="lazy" decoding="async" />
                </a>
              )
            ) : (
              <div className="artisan-portfolio-item media-unavailable" role="img" aria-label="الوسيط غير متاح">
                الوسيط غير متاح
              </div>
            )}
            <div className="portfolio-actions"><button type="button" className={likedItemIds.includes(item.id) ? "ghost active" : "ghost"} disabled={busy} onClick={() => void toggleLike(item)}>{likedItemIds.includes(item.id) ? "أعجبني" : "إعجاب"} · {item.like_count}</button><button type="button" className="ghost" onClick={() => void loadComments(item.id)}>التعليقات · {item.comment_count}</button></div>
            {comments[item.id] && <div className="portfolio-comments"><div className="portfolio-comment-list">{comments[item.id].map(comment => <article className="portfolio-comment" key={comment.id}><div><b>{comment.display_name}</b><p>{comment.body}</p></div>{session?.user.id === comment.user_id && <button type="button" className="danger" disabled={busy} onClick={() => void deleteComment(item, comment.id)}>حذف</button>}</article>)}</div>{session ? <form onSubmit={event => { event.preventDefault(); void addComment(item); }}><input aria-label="اكتب تعليقاً" maxLength={1000} value={commentDrafts[item.id] ?? ""} onChange={event => setCommentDrafts(current => ({ ...current, [item.id]: event.target.value }))} placeholder="اكتب تعليقاً على العمل…" /><button type="submit" className="primary small" disabled={busy || !(commentDrafts[item.id] ?? "").trim()}>نشر</button></form> : <p className="muted">سجّل الدخول لإضافة تعليق.</p>}</div>}
          </article>;
          })}</div>
        </section>}
      </>}
    </div>
    <footer>أمال © 2026 <span>من سطيف، لكل الجزائر.</span></footer>
  </main>;
}

