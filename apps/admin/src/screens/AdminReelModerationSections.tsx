import { useEffect, useState } from "react";
import { downloadApiBlob } from "@amal/ui";
import type { AdminDashboardState } from "../useAdminDashboard";

type DashboardSectionProps = { dashboard: AdminDashboardState };

function PendingReelPreview({ reelId }: { reelId: string }) {
  const [src, setSrc] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    void downloadApiBlob(`/api/v1/admin/reels/${reelId}/media`).then(blob => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setSrc(objectUrl);
    }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : "تعذرت معاينة الفيديو."); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [reelId]);
  if (error) return <small role="alert">{error}</small>;
  if (!src) return <small role="status">جارٍ تحميل معاينة الفيديو…</small>;
  return <video controls preload="metadata" playsInline aria-label="معاينة المقطع قبل الموافقة" src={src} style={{ width: "min(100%, 320px)", maxHeight: 480, borderRadius: 12, background: "#111" }} />;
}

export function AdminPendingReelsSection({ dashboard }: DashboardSectionProps) {
  const { pendingReels, busy, reviewReel, vc } = dashboard;

  return (
    <section id="reels" className={"panel" + vc("moderation")}>
      <div className="section-head">
        <div>
          <h2>مراجعة مقاطع Reels</h2>
          <p className="muted">لا يظهر المقطع للجمهور قبل اعتماده.</p>
        </div>
        <strong className="count">{pendingReels.length}</strong>
      </div>
      <div className="notification-list">
        {pendingReels.map((reel) => (
          <article className="notification-item" key={reel.id}>
            <div>
              <b>{reel.caption || "مقطع دون وصف"}</b>
              <p>الناشر: {reel.publisher_type} · {reel.publisher_id}</p>
              <PendingReelPreview reelId={reel.id} />
              <small>
                المقطع: {reel.id} · {new Date(reel.created_at).toLocaleString("ar-DZ")}
              </small>
            </div>
            <div>
              <button type="button" className="primary" disabled={busy} onClick={() => void reviewReel(reel.id, "approve")}>
                اعتماد ونشر
              </button>{" "}
              <button type="button" className="danger" disabled={busy} onClick={() => void reviewReel(reel.id, "reject")}>
                رفض
              </button>
            </div>
          </article>
        ))}
      </div>
      {!pendingReels.length && <p className="muted">لا توجد مقاطع بانتظار المراجعة.</p>}
    </section>
  );
}

export function AdminPortfolioModerationSection({ dashboard }: DashboardSectionProps) {
  const { portfolioComments, busy, reviewPortfolioComment, vc } = dashboard;

  return (
    <section id="portfolio-moderation" className={"panel" + vc("moderation")}>
      <div className="section-head">
        <div>
          <h2>تعليقات معرض أعمال الحرفيين</h2>
          <p className="muted">مراجعة التعليقات الاجتماعية دون المساس بتقييمات الخدمات.</p>
        </div>
        <strong className="count">{portfolioComments.length}</strong>
      </div>
      <div className="notification-list">
        {portfolioComments.map((comment) => (
          <article className="notification-item" key={comment.id}>
            <div>
              <b>{comment.display_name} · {comment.artisan_name}</b>
              <p>{comment.body}</p>
              <small>
                عنصر المعرض: {comment.item_id} · {comment.status === "visible" ? "ظاهر" : "مخفي"} ·{" "}
                {new Date(comment.created_at).toLocaleString("ar-DZ")}
              </small>
            </div>
            <div className="case-actions">
              {comment.status === "visible" && (
                <button type="button" className="ghost" disabled={busy} onClick={() => void reviewPortfolioComment(comment.id, "hide")}>
                  إخفاء
                </button>
              )}
              {comment.status === "hidden" && (
                <button type="button" className="primary" disabled={busy} onClick={() => void reviewPortfolioComment(comment.id, "restore")}>
                  استعادة
                </button>
              )}
              <button type="button" className="danger" disabled={busy} onClick={() => void reviewPortfolioComment(comment.id, "delete")}>
                حذف مخالف
              </button>
            </div>
          </article>
        ))}
      </div>
      {!portfolioComments.length && <p className="muted">لا توجد تعليقات ظاهرة أو مخفية بانتظار الإشراف.</p>}
    </section>
  );
}

export function AdminReelReportsSection({ dashboard }: DashboardSectionProps) {
  const { reelReports, busy, reviewReelReport, vc } = dashboard;

  return (
    <section id="reel-reports" className={"panel" + vc("moderation")}>
      <div className="section-head">
        <div>
          <h2>بلاغات Reels</h2>
          <p className="muted">مراجعة بلاغات المقاطع واتخاذ إجراء موثق.</p>
        </div>
        <strong className="count">{reelReports.length}</strong>
      </div>
      <div className="notification-list">
        {reelReports.map((report) => (
          <article className="notification-item" key={report.id}>
            <div>
              <b>{report.reason} · {report.caption || "مقطع دون وصف"}</b>
              <p>المقطع: {report.reel_id} · المبلّغ: {report.reporter_id}</p>
              {report.details && <p>{report.details}</p>}
              <small>الناشر: {report.publisher_type} · {report.publisher_id} · {report.status}</small>
            </div>
            <div className="case-actions">
              {report.status === "pending" && (
                <button type="button" className="ghost" disabled={busy} onClick={() => void reviewReelReport(report.id, "reviewing")}>
                  بدء المراجعة
                </button>
              )}
              <button type="button" className="primary" disabled={busy} onClick={() => void reviewReelReport(report.id, "resolved")}>
                حلّ البلاغ
              </button>
              <button type="button" className="danger" disabled={busy} onClick={() => void reviewReelReport(report.id, "dismissed")}>
                رفض البلاغ
              </button>
            </div>
          </article>
        ))}
      </div>
      {!reelReports.length && <p className="muted">لا توجد بلاغات Reels مفتوحة.</p>}
    </section>
  );
}

export function AdminReelAuditSection({ dashboard }: DashboardSectionProps) {
  const { publicationAudit, vc } = dashboard;

  return (
    <section id="reels-audit" className={"panel" + vc("moderation")}>
      <div className="section-head">
        <div>
          <h2>سجل قرارات نشر Reels</h2>
          <p className="muted">قرارات الاعتماد والرفض مع هوية المشرف.</p>
        </div>
        <strong className="count">{publicationAudit.length}</strong>
      </div>
      <div className="notification-list">
        {publicationAudit.map((item) => (
          <article className="notification-item" key={item.id}>
            <div>
              <b>{item.to_status === "published" ? "اعتماد ونشر" : "رفض"}</b>
              <p>المقطع: {item.reel_id} · المشرف: {item.actor_id}</p>
              <small>{new Date(item.created_at).toLocaleString("ar-DZ")}</small>
            </div>
          </article>
        ))}
      </div>
      {!publicationAudit.length && <p className="muted">لا توجد قرارات مسجلة بعد.</p>}
    </section>
  );
}

export function AdminReelDistributionSection({ dashboard }: DashboardSectionProps) {
  const { managedReels, busy, updateReelDistribution, updateReelPriority, vc } = dashboard;

  return (
    <section id="reel-distribution" className={"panel" + vc("moderation")}>
      <div className="section-head">
        <div>
          <h2>إدارة توزيع المقاطع المنشورة</h2>
          <p className="muted">إيقاف المقاطع مؤقتاً أو تحديد مدة ظهورها في الخلاصة.</p>
        </div>
        <strong className="count">{managedReels.length}</strong>
      </div>
      <div className="notification-list">
        {managedReels.map(reel => (
          <article className="notification-item" key={reel.id}>
            <div>
              <b>{reel.caption || "مقطع دون وصف"}</b>
              <p>الناشر: {reel.publisher_type} · {reel.publisher_id}</p>
              <small>
                الحالة: {reel.distribution_state} · الأولوية: {reel.admin_priority} · {reel.distribution_ends_at
                  ? `ينتهي في ${new Date(reel.distribution_ends_at).toLocaleString("ar-DZ")}`
                  : "دون تاريخ انتهاء"}
              </small>
              <small>المعرّف: {reel.id}</small>
            </div>
            <div className="case-actions">
              {reel.distribution_state === "active" ? (
                <button type="button" className="ghost" disabled={busy}
                  onClick={() => void updateReelDistribution(reel.id, "paused", reel.distribution_ends_at)}>
                  إيقاف مؤقت
                </button>
              ) : (
                <button type="button" className="primary" disabled={busy}
                  onClick={() => void updateReelDistribution(reel.id, "active", reel.distribution_ends_at && reel.distribution_ends_at > Date.now() ? reel.distribution_ends_at : null)}>
                  إعادة التفعيل
                </button>
              )}
              <button type="button" className="ghost" disabled={busy}
                onClick={() => void updateReelDistribution(reel.id, "active", Date.now() + 7 * 24 * 60 * 60 * 1000)}>
                7 أيام
              </button>
              <button type="button" className="ghost" disabled={busy}
                onClick={() => void updateReelDistribution(reel.id, "active", Date.now() + 30 * 24 * 60 * 60 * 1000)}>
                30 يوماً
              </button>
              <button type="button" className="ghost" disabled={busy}
                onClick={() => void updateReelDistribution(reel.id, "active", null)}>
                دون انتهاء
              </button>
              <button type="button" className="danger" disabled={busy}
                onClick={() => void updateReelDistribution(reel.id, "expired", Date.now())}>
                إنهاء الآن
              </button>
              <span className="muted">الأولوية</span>
              {[0, 10, 50, 100].map(priority => (
                <button key={priority} type="button" className={reel.admin_priority === priority ? "primary" : "ghost"} disabled={busy || reel.admin_priority === priority}
                  onClick={() => void updateReelPriority(reel.id, priority)}>
                  {priority}
                </button>
              ))}
            </div>
          </article>
        ))}
      </div>
      {!managedReels.length && <p className="muted">لا توجد مقاطع منشورة لإدارة توزيعها.</p>}
    </section>
  );
}
