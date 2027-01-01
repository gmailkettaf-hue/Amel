import type { AdminDashboardState } from "../useAdminDashboard";

type DashboardSectionProps = { dashboard: AdminDashboardState };

export function AdminArtisanReviewSection({ dashboard }: DashboardSectionProps) {
  const {
    artisanReviewQueue,
    artisanReviewReason,
    artisanLoginEmails,
    catalogCategories,
    newArtisanName,
    newArtisanEmail,
    newArtisanBio,
    newArtisanCommune,
    newArtisanAddress,
    newArtisanYears,
    newArtisanCategory,
    newArtisanService,
    newArtisanDescription,
    busy,
    setArtisanReviewReason,
    setArtisanLoginEmail,
    setNewArtisanName,
    setNewArtisanEmail,
    setNewArtisanBio,
    setNewArtisanCommune,
    setNewArtisanAddress,
    setNewArtisanYears,
    setNewArtisanCategory,
    setNewArtisanService,
    setNewArtisanDescription,
    createAdminArtisan,
    linkArtisanLoginEmail,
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
          بريد الدخول (اختياري)
          <input type="email" maxLength={254} value={newArtisanEmail} onChange={(event) => setNewArtisanEmail(event.target.value)} placeholder="name@example.com" />
          <small>إذا أُدخل، ينشئ الحرفي كلمة مروره عبر Firebase ويؤكد بريده بنفسه.</small>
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
              <label>
                ربط بريد دخول بعد التحقق من هوية الحرفي
                <input
                  type="email"
                  maxLength={254}
                  value={artisanLoginEmails[item.userId] ?? ""}
                  onChange={(event) => setArtisanLoginEmail(item.userId, event.target.value)}
                  placeholder="name@example.com"
                />
              </label>
              <button
                type="button"
                className="primary"
                disabled={busy || !(artisanLoginEmails[item.userId] ?? "").trim()}
                onClick={() => void linkArtisanLoginEmail(item.userId)}
              >
                ربط البريد بحساب الحرفي
              </button>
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
