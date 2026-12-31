import type { FormEvent } from "react";
import { API_BASE, safeHttpUrl } from "@amal/ui";
import type { Reel, ReelComment } from "../types";

function resolveReelMediaUrl(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const absoluteUrl = safeHttpUrl(value);
  if (absoluteUrl) return absoluteUrl;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\\\")) return undefined;
  return `${API_BASE}${value}`;
}

export { resolveReelMediaUrl };

type Props = {
  feed: Reel[];
  feedLoading: boolean;
  feedLoadFailed: boolean;
  nextCursor: string | null;
  loadingMore: boolean;
  active: string;
  comments: ReelComment[];
  commentsLoading: boolean;
  commentsLoadFailed: boolean;
  likedReels: Record<string, boolean>;
  followedPublishers: Record<string, boolean>;
  isAuthenticated: boolean;
  body: string;
  onView: (reelId: string) => void;
  onLike: (reelId: string) => void;
  onToggleFollow: (type: string, publisherId: string) => void;
  onOpenComments: (reelId: string) => void;
  onRetryComments: (reelId: string) => void;
  onComment: (event: FormEvent) => void;
  onBodyChange: (value: string) => void;
  onRetryFeed: () => void;
  onLoadMore: () => void;
};

export default function ReelFeed({
  feed, feedLoading, feedLoadFailed, nextCursor, loadingMore, active,
  comments, commentsLoading, commentsLoadFailed, likedReels, followedPublishers,
  isAuthenticated, body, onView, onLike, onToggleFollow, onOpenComments,
  onRetryComments, onComment, onBodyChange, onRetryFeed, onLoadMore,
}: Props) {
  return (
    <section className="feed" aria-label="مقاطع أمال">
      {feed.map((reel, index) => {
        const mediaSource = resolveReelMediaUrl(reel.media_url);
        return (
        <article className="reel-card" key={reel.reel_id}>
          <div className="reel-media">
            {mediaSource ? (
              <video
                src={mediaSource}
                title={reel.caption?.trim() || "مقطع من مجتمع أمال"}
                aria-label={reel.caption?.trim() || "مقطع فيديو من مجتمع أمال"}
                controls
                playsInline
                preload="metadata"
                onPlay={() => onView(reel.reel_id)}
              />
            ) : (
              <>
                <div className="media-decoration" aria-hidden="true"><span>أ</span><i /><b /></div>
                <div className="media-status"><span className="status-icon">▶</span><strong>الفيديو غير متاح</strong><small>قد يكون الملف غير متاح حالياً.</small></div>
              </>
            )}
            <span className="media-index">REEL · {String(index + 1).padStart(2, "0")}</span>
          </div>
          <div className="reel-info">
            <div className="publisher">
              <span className="publisher-avatar">{reel.publisher_type === "artisan" ? "ح" : "أ"}</span>
              <div><strong>{reel.publisher_type === "artisan" ? "حرفي على أمال" : "مجتمع أمال"}</strong><small>محتوى منشور</small></div>
              <button type="button" className="follow-button" aria-label={followedPublishers[`${reel.publisher_type}:${reel.publisher_id}`] ? "إلغاء متابعة الناشر" : "متابعة الناشر"} onClick={() => onToggleFollow(reel.publisher_type, reel.publisher_id)}>
                {followedPublishers[`${reel.publisher_type}:${reel.publisher_id}`] ? "إلغاء المتابعة" : "متابعة"}
              </button>
            </div>
            {reel.caption && <p className="caption">{reel.caption}</p>}
            <div className="reel-actions">
              <button type="button" onClick={() => onLike(reel.reel_id)} aria-label="تسجيل الإعجاب" aria-pressed={Boolean(likedReels[reel.reel_id])}>{likedReels[reel.reel_id] ? "♥" : "♡"} <span>{reel.like_count}</span></button>
              <button type="button" onClick={() => onOpenComments(reel.reel_id)} aria-expanded={active === reel.reel_id} aria-label={`التعليقات، ${reel.comment_count}`}>التعليقات <span>{reel.comment_count}</span></button>
              <span className="views">{reel.view_count} مشاهدة</span>
            </div>
            {active === reel.reel_id && (
              <div className="comments">
                {commentsLoading ? <p className="no-comments" role="status" aria-live="polite">جارٍ تحميل التعليقات…</p> :
                  commentsLoadFailed ? <div role="alert"><p className="no-comments">تعذر تحميل التعليقات.</p><button type="button" onClick={() => onRetryComments(reel.reel_id)}>إعادة المحاولة</button></div> :
                  comments.length ? comments.map(item => <p key={item.id}><b>مستخدم أمال</b>{item.body}</p>) : <p className="no-comments">لا توجد تعليقات بعد.</p>}
                <form onSubmit={onComment}>
                  <input aria-label="اكتب تعليقاً" value={body} onChange={event => onBodyChange(event.target.value)} placeholder={isAuthenticated ? "اكتب تعليقاً…" : "سجّل الدخول للتعليق"} maxLength={1000} />
                  <button type="submit" disabled={!body.trim() || commentsLoading || commentsLoadFailed}>نشر</button>
                </form>
              </div>
            )}
          </div>
        </article>
      );
      })}
      {feedLoading && !feed.length && <div className="empty-state" role="status" aria-live="polite"><span>…</span><h3>جارٍ تحميل المقاطع</h3><p>نجهّز لك أحدث الأعمال المنشورة.</p></div>}
      {!feedLoading && feedLoadFailed && !feed.length && <div className="empty-state" role="alert"><h3>تعذر تحميل المقاطع</h3><p>تحقق من اتصالك ثم حاول مجدداً.</p><button type="button" onClick={onRetryFeed}>إعادة المحاولة</button></div>}
      {!feedLoading && !feedLoadFailed && !feed.length && <div className="empty-state"><span>✳</span><h3>البداية من هنا</h3><p>لا توجد مقاطع منشورة حالياً. ستظهر الأعمال المعتمدة هنا.</p></div>}
      {nextCursor && <div className="feed-more"><button type="button" disabled={loadingMore} onClick={onLoadMore}>{loadingMore ? "جارٍ التحميل…" : "عرض المزيد"}</button></div>}
    </section>
  );
}
