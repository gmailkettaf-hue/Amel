import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, isStaleSessionRequest, logout, restoreSession, type AmalSession } from "@amal/ui";
import AdvertisingWorkspaceSections from "./components/AdvertisingWorkspaceSections";
import type { Campaign, Creative, Report, ReviewCampaign, Section } from "./types";

const coreAppUrl = ((import.meta.env as ImportMetaEnv & { VITE_CORE_APP_URL?: string }).VITE_CORE_APP_URL?.trim()) || (import.meta.env.DEV ? "http://localhost:5173/" : "https://amal-core.pages.dev/");

const sections: { id: Section; label: string; mark: string }[] = [
  { id: "overview", label: "نظرة عامة", mark: "◫" },
  { id: "campaigns", label: "طلبات الإعلانات", mark: "▤" },
  { id: "creatives", label: "المواد الإعلانية", mark: "▧" },
  { id: "reports", label: "النتائج والقياس", mark: "⌁" },
  { id: "review", label: "مراجعة الطلبات", mark: "✓" },
  { id: "settings", label: "إعدادات الحساب", mark: "⚙" },
];

export default function App() {
  const [session, setSession] = useState<AmalSession | null>(null);
  const [section, setSection] = useState<Section>("overview");
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [reviewQueue, setReviewQueue] = useState<ReviewCampaign[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const selectedIdRef = useRef("");
  const [creatives, setCreatives] = useState<Creative[]>([]);
  const creativesRequestRef = useRef(0);
  const [reports, setReports] = useState<Report[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [apiReady, setApiReady] = useState<boolean | null>(null);
  const workspaceRequestRef = useRef(0);
  const isAdmin = Boolean(session?.user.roles.some(role => role === "admin" || role === "super_admin"));

  const loadReviewQueue = useCallback(async (requestId: number) => {
    if (!isAdmin) {
      if (requestId === workspaceRequestRef.current) setReviewQueue([]);
      return;
    }
    const result = await api<{ campaigns: ReviewCampaign[] }>("/api/v1/advertising/admin/pending");
    if (requestId === workspaceRequestRef.current) setReviewQueue(result.campaigns);
  }, [isAdmin]);

  const loadReports = useCallback(async (items: Campaign[], requestId: number) => {
    const result = await Promise.all(items.map(item =>
      api<Report>(`/api/v1/advertising/campaigns/${item.id}/report`).catch(cause => {
        if (isStaleSessionRequest(cause)) throw cause;
        return null;
      })
    ));
    if (requestId === workspaceRequestRef.current) {
      setReports(result.filter((item): item is Report => item !== null));
      if (result.some(item => item === null)) setError("تعذر تحميل نتائج بعض الحملات؛ أعد تحديث مساحة الإعلانات.");
    }
  }, []);

  const loadWorkspace = useCallback(async () => {
    const requestId = ++workspaceRequestRef.current;
    setLoading(true); setError("");
    try {
      if (isAdmin) {
        await loadReviewQueue(requestId);
        if (requestId === workspaceRequestRef.current) { setCampaigns([]); setReports([]); setApiReady(true); }
        return;
      }
      const result = await api<{ campaigns: Campaign[] }>("/api/v1/advertising/campaigns/me");
      if (requestId !== workspaceRequestRef.current) return;
      setCampaigns(result.campaigns);
      await Promise.all([loadReviewQueue(requestId), loadReports(result.campaigns, requestId)]);
      if (requestId === workspaceRequestRef.current) setApiReady(true);
    } catch (cause) { if (isStaleSessionRequest(cause)) return;
      if (requestId === workspaceRequestRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر تحميل بيانات الإعلانات");
        setApiReady(false);
      }
    } finally {
      if (requestId === workspaceRequestRef.current) setLoading(false);
    }
  }, [isAdmin, loadReviewQueue, loadReports]);

  useEffect(() => {
    void restoreSession().then(current => { if (current) setSession(current); }).catch(cause => { if (!isStaleSessionRequest(cause)) setError(cause instanceof Error ? cause.message : "تعذر استعادة الجلسة. أعد المحاولة."); });
  }, []);
  useEffect(() => { if (session) void loadWorkspace(); }, [session, loadWorkspace]);

  const selectedCampaign = campaigns.find(item => item.id === selectedId) ?? null;
  const selectedReport = reports.find(item => item.campaignId === selectedId);
  const totals = useMemo(() => reports.reduce((sum, report) => {
    for (const event of report.events) {
      if (event.event_type === "impression") sum.impressions += event.total;
      if (event.event_type === "click") sum.clicks += event.total;
    }
    return sum;
  }, { impressions: 0, clicks: 0 }), [reports]);

  function updateSelectedId(id: string) {
    selectedIdRef.current = id;
    setSelectedId(id);
  }

  async function signOut() {
    workspaceRequestRef.current += 1;
    creativesRequestRef.current += 1;
    updateSelectedId("");
    await logout(); setSession(null); setCampaigns([]); setReports([]); setReviewQueue([]); setCreatives([]);
    setError(""); setNotice(""); setApiReady(null); setSection("overview");
  }
  async function createCampaign(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement);
    setBusy(true); setError(""); setNotice("");
    try {
      const startsAt = new Date(String(form.get("startsAt"))).getTime();
      const endsAt = new Date(String(form.get("endsAt"))).getTime();
      await api("/api/v1/advertising/campaigns", { method: "POST", body: JSON.stringify({
        name: String(form.get("name")), objective: String(form.get("objective")),
        budgetMinor: Math.round(Number(form.get("budget")) * 100), startsAt, endsAt,
      }) });
      formElement.reset(); setNotice("تم إنشاء طلب الإعلان كمسودة. أضف مادته ثم أرسله للمراجعة."); await loadWorkspace();
    } catch (cause) { if (isStaleSessionRequest(cause)) return; setError(cause instanceof Error ? cause.message : "تعذر إنشاء الحملة"); }
    finally { setBusy(false); }
  }
  async function addCreative(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selectedCampaign) return;
    const targetCampaignId = selectedCampaign.id;
    const formElement = event.currentTarget;
    const form = new FormData(formElement); setBusy(true); setError(""); setNotice("");
    try {
      await api(`/api/v1/advertising/campaigns/${selectedCampaign.id}/creatives`, {
        method: "POST", body: JSON.stringify({ title: String(form.get("title")), assetId: String(form.get("assetId")), destinationUrl: String(form.get("destinationUrl")) }),
      });
      formElement.reset(); setNotice("تمت إضافة مادة إلى الطلب الإعلاني.");
      if (selectedIdRef.current === targetCampaignId) await loadCreatives(targetCampaignId);
      await loadWorkspace();
    } catch (cause) { if (isStaleSessionRequest(cause)) return; setError(cause instanceof Error ? cause.message : "تعذرت إضافة المادة"); }
    finally { setBusy(false); }
  }
  async function loadCreatives(id: string) {
    const requestId = ++creativesRequestRef.current;
    updateSelectedId(id);
    setCreatives([]);
    if (!id) return;
    try {
      const result = await api<{ creatives: Creative[] }>(`/api/v1/advertising/campaigns/${id}/creatives`);
      if (requestId === creativesRequestRef.current) setCreatives(result.creatives);
    } catch (cause) { if (isStaleSessionRequest(cause)) return;
      if (requestId === creativesRequestRef.current) setError(cause instanceof Error ? cause.message : "تعذر تحميل المواد");
    }
  }
  async function submitCampaign(id: string) {
    setBusy(true); setError(""); setNotice("");
    try { await api(`/api/v1/advertising/campaigns/${id}/submit`, { method: "POST" }); setNotice("تم إرسال طلب الإعلان إلى الإدارة للمراجعة."); await loadWorkspace(); }
    catch (cause) { if (isStaleSessionRequest(cause)) return; setError(cause instanceof Error ? cause.message : "تعذر إرسال الحملة"); }
    finally { setBusy(false); }
  }
  async function reviewCampaign(id: string, decision: "approve" | "reject") {
    const note = decision === "reject" ? window.prompt("سبب الرفض (اختياري):") ?? "" : "";
    setBusy(true); setError(""); setNotice("");
    try {
      await api(`/api/v1/advertising/admin/campaigns/${id}/review`, { method: "PATCH", body: JSON.stringify({ decision, ...(note ? { note } : {}) }) });
      setNotice(decision === "approve" ? "تمت الموافقة على الحملة." : "تم رفض الحملة."); await loadWorkspace();
    } catch (cause) { if (isStaleSessionRequest(cause)) return; setError(cause instanceof Error ? cause.message : "تعذرت مراجعة الحملة"); }
    finally { setBusy(false); }
  }

  if (!session) return <main className="auth-page" dir="rtl">
    <section className="auth-card">
      <div className="brand-lockup"><span className="brand-mark">أ</span><span>أمال <b>ADVERTISING</b></span></div>
      <span className="eyebrow">بوابة الدخول الموحدة</span><h1>طلبات الإعلانات المحلية.</h1>
      <p>تسجيل الدخول إلى جميع مساحات أمال يتم حصرياً من صفحة Core.</p>
      <a className="back-core" href={`${coreAppUrl}?returnTo=${encodeURIComponent(window.location.href)}`}>المتابعة إلى تسجيل الدخول في Core</a>
      {error && <p className="error-message" role="alert">{error}</p>}
    </section>
  </main>;

  return <main className="advertising-app" dir="rtl">
    <aside className="sidebar">
      <a className="brand-lockup" href={coreAppUrl}><span className="brand-mark">أ</span><span>أمال <b>ADVERTISING</b></span></a>
      <div className="workspace-label">مساحة إدارة الإعلانات</div>
      <nav aria-label="قائمة الإعلانات">{sections.filter(item => item.id !== "review" || isAdmin).map(item =>
        <button type="button" key={item.id} className={section === item.id ? "side-link selected" : "side-link"} onClick={() => setSection(item.id)}><span className="side-icon">{item.mark}</span>{item.label}</button>
      )}</nav>
      <div className="sidebar-bottom"><span className="account-avatar">{(session.user.displayName || "م").slice(0,1)}</span><div className="account-copy"><strong>{session.user.displayName || "حساب أمال"}</strong><small>{session.user.phone}</small></div><button type="button" className="logout-button" onClick={() => void signOut()} aria-label="تسجيل الخروج">↗</button></div>
    </aside>
    <section className="main-area">
      <header className="topbar"><div><span className="eyebrow">AMAL BUSINESS</span><h1>{sections.find(item => item.id === section)?.label}</h1></div><div className="topbar-actions"><span className="account-chip">{isAdmin ? "إدارة المالك" : "حساب معلن"}</span><a href={coreAppUrl}>الرئيسية ↗</a></div></header>
      <section className="welcome-panel"><div className="welcome-copy"><span className="eyebrow">مساحة مستقلة داخل أمال</span><h2>إعلانات تصنع<br/><em>فرصاً حقيقية.</em></h2><p>أرسل طلبك الإعلاني وتابع حالته ونتائجه. قرار النشر والتفعيل بيد الإدارة فقط.</p></div><div className="welcome-visual" aria-hidden="true"><div className="visual-orbit orbit-one"/><div className="visual-orbit orbit-two"/><span>أ</span><small>REACH · CONNECT · GROW</small></div><div className="welcome-index">01 / ADVERTISING</div></section>
      {error && <div className="status-banner warning" role="alert">{error}</div>}
      {notice && <div className="status-banner info" role="status">{notice}</div>}
      {apiReady === false && <div className="status-banner warning" role="status">تعذر تحميل بيانات الإعلانات من الخادم.</div>}
      <div className="section-title-row"><div><span className="eyebrow">WORKSPACE</span><h2>{section === "overview" ? "ملخص نشاطك الإعلاني" : sections.find(item => item.id === section)?.label}</h2></div><button type="button" className="secondary-button" disabled={loading} onClick={() => void loadWorkspace()}>{loading ? "جارٍ التحديث…" : "تحديث البيانات"}</button></div>
      <AdvertisingWorkspaceSections
        section={section}
        isAdmin={isAdmin}
        campaigns={campaigns}
        reviewQueue={reviewQueue}
        selectedId={selectedId}
        selectedCampaign={selectedCampaign}
        selectedReport={selectedReport}
        creatives={creatives}
        totals={totals}
        busy={busy}
        session={session}
        apiReady={apiReady}
        onCreateCampaign={createCampaign}
        onAddCreative={addCreative}
        onLoadCreatives={id => void loadCreatives(id)}
        onSelectCampaign={updateSelectedId}
        onOpenCampaign={id => { void loadCreatives(id); setSection("creatives"); }}
        onSubmitCampaign={id => void submitCampaign(id)}
        onReviewCampaign={(id, decision) => void reviewCampaign(id, decision)}
      />
      <footer className="app-footer"><a href={coreAppUrl}>أمال CORE</a><span>الإعلانات التجارية · إدارة ومراجعة وقياس</span><b>AMAL / ADVERTISING</b></footer>
    </section>
  </main>;
}

function CampaignTable({ items, onSelect }: { items: Campaign[]; onSelect: (id: string) => void }) {
  return <div className="table-wrap"><table><thead><tr><th>الحملة</th><th>الهدف</th><th>الميزانية المخططة</th><th>الحالة</th><th>الفترة</th><th></th></tr></thead><tbody>
    {items.map(item => <tr key={item.id}><td>{item.name}</td><td>{item.objective}</td><td>{money(item.budget_minor)}</td><td><span className={`status-pill status-${item.status}`}>{statusLabels[item.status] ?? item.status}</span>{item.review_note && <small className="table-subtitle">{item.review_note}</small>}</td><td>{date(item.starts_at)} – {date(item.ends_at)}</td><td><button type="button" className="table-action" onClick={() => onSelect(item.id)}>فتح</button></td></tr>)}
    {items.length === 0 && <tr><td colSpan={6}>لا توجد حملات بعد. أنشئ أول حملة من قسم الحملات.</td></tr>}
  </tbody></table></div>;
}
