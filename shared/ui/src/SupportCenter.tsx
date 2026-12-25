import { useCallback, useEffect, useState, type FormEvent } from "react";

type SupportCase = {
  id: string;
  subject: string;
  status: "open" | "pending_customer" | "pending_support" | "resolved" | "closed";
  latest_message?: string | null;
  created_at: number;
  updated_at: number;
};
type SupportMessage = { id: string; case_id: string; sender_id: string; body: string; created_at: number };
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
  const [cases, setCases] = useState<SupportCase[]>([]);
  const [activeId, setActiveId] = useState("");
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [reply, setReply] = useState("");
  const [status, setStatus] = useState<SupportCase["status"]>("pending_support");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [noticeHistory, setNoticeHistory] = useState<Array<{from_status:string;to_status:string;created_at:number}>>([]);
  const base = admin ? "/api/v1/admin/support/cases" : "/api/v1/support/cases";

  const loadCases = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await request<{ cases: SupportCase[] }>(base);
      setCases(result.cases ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر تحميل طلبات الدعم");
    } finally {
      setLoading(false);
    }
  }, [base, request]);

  async function openCase(id: string) {
    setActiveId(id);
    setMessages([]);
    setError("");
    try {
      const result = await request<{ messages: SupportMessage[] }>(base + "/" + id + "/messages");
      setMessages(result.messages ?? []);
      const selected = cases.find(item => item.id === id);
      if (selected) setStatus(selected.status);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر تحميل المحادثة");
    }
  }

  useEffect(() => { void loadCases(); }, [loadCases]);

  async function createCase(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await request<{ id: string }>(base, {
        method: "POST",
        body: JSON.stringify({ subject: subject.trim(), body: body.trim() }),
      });
      setSubject("");
      setBody("");
      await loadCases();
      await openCase(result.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر إرسال طلب الدعم");
    } finally {
      setBusy(false);
    }
  }

  async function sendReply(event: FormEvent) {
    event.preventDefault();
    if (!activeId || !reply.trim()) return;
    setBusy(true);
    setError("");
    try {
      await request(base + "/" + activeId + "/messages", {
        method: "POST",
        body: JSON.stringify({ body: reply.trim() }),
      });
      setReply("");
      await openCase(activeId);
      await loadCases();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر إرسال الرد");
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(next: SupportCase["status"]) {
    if (!activeId) return;
    setBusy(true);
    setError("");
    try {
      await request(base + "/" + activeId + "/status", {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      setStatus(next);
      await loadCases();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر تحديث الحالة");
    } finally {
      setBusy(false);
    }
  }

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
      {admin && activeId && <button type="button" className="ghost" disabled={busy} onClick={() => void request<{history: Array<{from_status:string;to_status:string;created_at:number}>}>(base + "/" + activeId + "/status-history").then(result => setNoticeHistory(result.history ?? [])).catch(cause => setError(cause instanceof Error ? cause.message : "تعذر تحميل سجل الحالة"))}>عرض سجل الحالة</button>}
      {admin && <StatusHistory history={noticeHistory} />}
    </section>
  );
}

function StatusHistory({ history }: { history: Array<{ from_status: string; to_status: string; created_at: number }> }) {
  if (!history.length) return null;
  return <ul className="muted">{history.map((entry, index) => <li key={index}>{entry.from_status} ← {entry.to_status} · {new Date(entry.created_at).toLocaleString("ar-DZ")}</li>)}</ul>;
}
