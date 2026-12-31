import { useSupportCenter, type SupportCase } from "./useSupportCenter";

type SupportCenterProps = {
  request: <T>(path: string, init?: RequestInit) => Promise<T>;
  admin?: boolean;
};
const statusLabels: Record<SupportCase["status"], string> = {
  open: "مفتوحة",
  pending_customer: "بانتظار ردّك",
  pending_support: "بانتظار الدعم",
  resolved: "تم الحل",
  closed: "مغلقة",
};

export function SupportCenter({ request, admin = false }: SupportCenterProps) {
  const support = useSupportCenter(request, admin);
  const {
    cases, activeId, messages, subject, body, reply, status, busy, loading, error, noticeHistory,
    setSubject, setBody, setReply, loadCases, openCase, createCase, sendReply, updateStatus, loadStatusHistory,
  } = support;

  return (
    <section id="support" className={admin ? "panel" : "section"}>
      <div className="section-head">
        <div><span className="eyebrow">المساعدة</span><h2>{admin ? "طلبات الدعم الخاصة" : "الدعم والمساعدة"}</h2>
          <p className="muted">{admin ? "متابعة شكاوى العملاء والحرفيين والرد عليها." : "أرسل استفسارك وتابع الردود من داخل حسابك."}</p>
        </div>
        <button type="button" className="ghost" disabled={loading || busy} onClick={() => void loadCases()}>تحديث</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {!admin && <form onSubmit={createCase} className="support-create">
        <label>عنوان الطلب<input required minLength={4} maxLength={120} value={subject} onChange={event => setSubject(event.target.value)} placeholder="مثلاً: مشكلة في الحساب" /></label>
        <label>اشرح المشكلة<textarea required minLength={1} maxLength={4000} value={body} onChange={event => setBody(event.target.value)} /></label>
        <button type="submit" className="primary" disabled={busy || subject.trim().length < 4 || !body.trim()}>إرسال إلى الدعم</button>
      </form>}
      <div className="support-layout">
        <div className="notification-list">
          {cases.map(item => <button type="button" className={activeId === item.id ? "notification-item unread" : "notification-item"} key={item.id} onClick={() => void openCase(item.id)}>
            <b>{item.subject}</b><p>{item.latest_message || "لا توجد رسائل"}</p><small>{statusLabels[item.status] || item.status} · {new Date(item.updated_at).toLocaleString("ar-DZ")}</small>
          </button>)}
          {!loading && cases.length === 0 && <p className="muted">لا توجد طلبات دعم بعد.</p>}
        </div>
        {activeId && <div className="chat-panel">
          <div className="chat-messages" aria-live="polite">
            {messages.map(message => <article className="chat-message" key={message.id}><p>{message.body}</p><small>{new Date(message.created_at).toLocaleString("ar-DZ")}</small></article>)}
            {!messages.length && <p className="muted">لا توجد رسائل في هذا الطلب.</p>}
          </div>
          {admin && <label>حالة الطلب<select value={status} disabled={busy} onChange={event => void updateStatus(event.target.value as SupportCase["status"])}>
            <option value="open">مفتوحة</option><option value="pending_support">بانتظار الدعم</option><option value="pending_customer">بانتظار العميل</option><option value="resolved">تم الحل</option><option value="closed">مغلقة</option>
          </select></label>}
          {status !== "resolved" && status !== "closed" && <form className="chat-compose" onSubmit={sendReply}>
            <input aria-label="الرد" maxLength={4000} value={reply} onChange={event => setReply(event.target.value)} placeholder="اكتب ردك…" />
            <button type="submit" className="primary" disabled={busy || !reply.trim()}>إرسال</button>
          </form>}
        </div>}
      </div>
      {admin && activeId && <button type="button" className="ghost" disabled={busy} onClick={() => void loadStatusHistory()}>عرض سجل الحالة</button>}
      {admin && <StatusHistory history={noticeHistory} />}
    </section>
  );
}

function StatusHistory({ history }: { history: Array<{ from_status: string; to_status: string; created_at: number }> }) {
  if (!history.length) return null;
  return <ul className="muted">{history.map((entry, index) => <li key={index}>{entry.from_status} ← {entry.to_status} · {new Date(entry.created_at).toLocaleString("ar-DZ")}</li>)}</ul>;
}
