import type { AdminDashboardState } from "../useAdminDashboard";

type DashboardSectionProps = { dashboard: AdminDashboardState };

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
