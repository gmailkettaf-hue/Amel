import type { AdminDashboardState } from "../useAdminDashboard";

type DashboardSectionProps = { dashboard: AdminDashboardState };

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

export function AdminArtisanReviewSection({ dashboard }: DashboardSectionProps) {
  const {
    artisanReviewQueue,
    artisanReviewReason,
    catalogCategories,
    newArtisanName,
    newArtisanBio,
    newArtisanCommune,
    newArtisanAddress,
    newArtisanYears,
    newArtisanCategory,
    newArtisanService,
    newArtisanDescription,
    busy,
    setArtisanReviewReason,
    setNewArtisanName,
    setNewArtisanBio,
    setNewArtisanCommune,
    setNewArtisanAddress,
    setNewArtisanYears,
    setNewArtisanCategory,
    setNewArtisanService,
    setNewArtisanDescription,
    createAdminArtisan,
    deleteAdminArtisan,
    reviewArtisan,
    vc,
  } = dashboard;

  return (
    <section id="artisan-review" className={"panel" + vc("moderation")}>
      <div className="section-head">
        <div>
          <h2>إدارة دليل الحرفيين</h2>
          <p className="muted">إضافة حرفيين من مصادر خارجية بمعرّف داخلي، ثم اعتماد ملفاتهم لنشرها في الدليل.</p>
        </div>
        <strong className="count">{artisanReviewQueue.length}</strong>
      </div>
      <form onSubmit={createAdminArtisan}>
        <h3>إضافة حرفي</h3>
        <label>
          اسم الحرفي
          <input required minLength={2} maxLength={80} value={newArtisanName} onChange={(event) => setNewArtisanName(event.target.value)} />
        </label>
        <label>
          البلدية
          <input required minLength={2} maxLength={100} value={newArtisanCommune} onChange={(event) => setNewArtisanCommune(event.target.value)} />
        </label>
        <label>
          العنوان التفصيلي
          <input maxLength={250} value={newArtisanAddress} onChange={(event) => setNewArtisanAddress(event.target.value)} />
        </label>
        <label>
          نبذة مهنية
          <textarea maxLength={1000} value={newArtisanBio} onChange={(event) => setNewArtisanBio(event.target.value)} />
        </label>
        <label>
          سنوات الخبرة
          <input type="number" min="0" max="60" value={newArtisanYears} onChange={(event) => setNewArtisanYears(event.target.value)} />
        </label>
        <label>
          التخصص / التصنيف
          <select value={newArtisanCategory} onChange={(event) => setNewArtisanCategory(event.target.value)}>
            <option value="">بدون خدمة أولية</option>
            {catalogCategories.filter((item) => item.isActive).map((item) => (
              <option key={item.id} value={item.id}>{item.nameAr}</option>
            ))}
          </select>
        </label>
        <label>
          الخدمة الأولى
          <input maxLength={100} value={newArtisanService} onChange={(event) => setNewArtisanService(event.target.value)} />
        </label>
        <label>
          وصف الخدمة
          <textarea maxLength={1000} value={newArtisanDescription} onChange={(event) => setNewArtisanDescription(event.target.value)} />
        </label>
        <button
          type="submit"
          className="primary"
          disabled={
            busy ||
            !newArtisanName.trim() ||
            !newArtisanCommune.trim() ||
            Boolean(newArtisanCategory) !== Boolean(newArtisanService.trim())
          }
        >
          إضافة الحرفي
        </button>
      </form>
      <div className="notification-list">
        {artisanReviewQueue.map((item) => (
          <article className="notification-item" key={item.userId}>
            <div>
              <b>{item.displayName}</b>
              <p>
                {item.commune}{item.addressText ? ` · ${item.addressText}` : ""} · الخبرة: {item.yearsExperience} سنوات · الحالة: {item.approvalStatus}
              </p>
              <small>{item.bio || "لا توجد نبذة"} · المعرّف: {item.userId}</small>
            </div>
            <div className="case-actions">
              {item.approvalStatus === "pending" && (
                <>
                  <label>
                    سبب الرفض (إلزامي عند الرفض)
                    <textarea
                      maxLength={500}
                      minLength={5}
                      value={artisanReviewReason}
                      onChange={(event) => setArtisanReviewReason(event.target.value)}
                      placeholder="اكتب ما يجب استكماله أو تصحيحه"
                    />
                  </label>
                  <button type="button" className="primary" disabled={busy} onClick={() => void reviewArtisan(item.userId, "approve")}>
                    اعتماد الملف
                  </button>
                  <button
                    type="button"
                    className="danger"
                    disabled={busy || artisanReviewReason.trim().length < 5}
                    onClick={() => void reviewArtisan(item.userId, "reject")}
                  >
                    رفض مع السبب
                  </button>
                </>
              )}
              <button type="button" className="danger" disabled={busy} onClick={() => void deleteAdminArtisan(item.userId)}>
                حذف من الدليل
              </button>
            </div>
          </article>
        ))}
      </div>
      {!artisanReviewQueue.length && <p className="muted">لا توجد ملفات حرفيين.</p>}
    </section>
  );
}

export function AdminModerationSection({ dashboard }: DashboardSectionProps) {
  const { filter, query, busy, setFilter, setQuery, decide, vc, visible } = dashboard;

  return (
    <section id="moderation" className={"panel" + vc("moderation")}>
      <div className="section-head">
        <div>
          <h2>قائمة البلاغات</h2>
          <p className="muted">كل إجراء يُسجل في سجل الإدارة.</p>
        </div>
        <strong className="count">{visible.length}</strong>
      </div>
      <label className="filter-field">
        بحث في البلاغات
        <input aria-label="بحث في البلاغات" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="السبب أو المعرّف أو نوع البلاغ" />
      </label>
      <div className="tabs">
        <button type="button" className={filter === "open" ? "active" : ""} onClick={() => setFilter("open")}>المفتوحة</button>
        <button type="button" className={filter === "resolved" ? "active" : ""} onClick={() => setFilter("resolved")}>المحلولة</button>
        <button type="button" className={filter === "dismissed" ? "active" : ""} onClick={() => setFilter("dismissed")}>المرفوضة</button>
        <button type="button" className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>الكل</button>
      </div>
      {busy && <p role="status">جارٍ التحميل…</p>}
      {visible.map((item) => (
        <article className="case-row" key={item.id}>
          <div className="case-main">
            <b>{item.target_type} · {item.target_id}</b>
            <p>{item.reason}</p>
            <small>المبلّغ: {item.reporter_id} · {new Date(item.created_at).toLocaleString("ar-DZ")}</small>
          </div>
          <div className="case-actions">
            <span className="status">{item.status}</span>
            {item.status !== "resolved" && (
              <button type="button" className="ghost" disabled={busy} onClick={() => void decide(item.id, "resolved")}>حلّ البلاغ</button>
            )}
            {item.status !== "dismissed" && (
              <button type="button" className="danger" disabled={busy} onClick={() => void decide(item.id, "dismissed")}>رفض</button>
            )}
            {item.status === "pending" && (
              <button type="button" className="ghost" disabled={busy} onClick={() => void decide(item.id, "reviewing")}>بدء المراجعة</button>
            )}
          </div>
        </article>
      ))}
      {!busy && !visible.length && <div className="empty"><b>لا توجد بلاغات في هذا التصنيف</b></div>}
    </section>
  );
}
