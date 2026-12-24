import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, authenticate, isStaleSessionRequest, logout, restoreSession, type AmalSession } from "@amal/ui";

const coreAppUrl = ((import.meta.env as ImportMetaEnv & { VITE_CORE_APP_URL?: string }).VITE_CORE_APP_URL?.trim()) || (import.meta.env.DEV ? "http://localhost:5173/" : "https://amal-core.pages.dev/");

type Section = "overview" | "campaigns" | "creatives" | "reports" | "review" | "settings";
type Campaign = {
  id: string; name: string; objective: "awareness" | "traffic" | "leads";
  budget_minor: number; starts_at: number; ends_at: number; status: string;
  review_note?: string | null; created_at: number;
};
type Creative = {
  id: string; title: string; asset_id: string; destination_url: string;
  status: string; review_note?: string | null; created_at: number;
};
type ReviewCreative = { id:string; title:string; asset_id:string; destination_url:string; status:string; review_note?:string|null };
type ReviewCampaign = Campaign & { owner_id: string; creative_count: number; creatives: ReviewCreative[] };
type Report = { campaignId: string; events: { event_type: string; surface: string; total: number }[] };
const sections: { id: Section; label: string; mark: string }[] = [
  { id: "overview", label: "نظرة عامة", mark: "◫" },
  { id: "campaigns", label: "الحملات", mark: "▤" },
  { id: "creatives", label: "المواد الإعلانية", mark: "▧" },
  { id: "reports", label: "النتائج والقياس", mark: "⌁" },
  { id: "review", label: "مراجعة الحملات", mark: "✓" },
  { id: "settings", label: "إعدادات الحساب", mark: "⚙" },
];
const statusLabels: Record<string, string> = {
  draft: "مسودة", pending_review: "بانتظار المراجعة", approved: "مقبولة",
  rejected: "مرفوضة", paused: "متوقفة", completed: "مكتملة",
};
const money = (minor: number) => new Intl.NumberFormat("ar-DZ", { maximumFractionDigits: 2 }).format(minor / 100) + " دج";
const date = (value: number) => new Intl.DateTimeFormat("ar-DZ", { dateStyle: "medium" }).format(new Date(value));

export default function App() {
  const [session, setSession] = useState<AmalSession | null>(null);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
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
  }, [loadReviewQueue, loadReports]);

  useEffect(() => {
    void restoreSession().then(current => { if (current) setSession(current); }).catch(() => undefined);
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

  async function signIn(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const value = identifier.trim();
      setSession(await authenticate("/api/v1/accounts/login", {
        ...(value.includes("@") ? { email: value.toLowerCase() } : { phone: value }), password,
      }));
      setPassword("");
    } catch (cause) { if (isStaleSessionRequest(cause)) return; setError(cause instanceof Error ? cause.message : "تعذر تسجيل الدخول"); }
    finally { setBusy(false); }
  }
  function updateSelectedId(id: string) {
    selectedIdRef.current = id;
    setSelectedId(id);
  }

  async function signOut() {
    workspaceRequestRef.current += 1;
    creativesRequestRef.current += 1;
    updateSelectedId("");
    await logout(); setSession(null); setCampaigns([]); setReports([]); setReviewQueue([]); setCreatives([]);
    setIdentifier(""); setPassword(""); setError(""); setNotice(""); setApiReady(null); setSection("overview");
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
      formElement.reset(); setNotice("تم إنشاء الحملة كمسودة."); await loadWorkspace();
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
      formElement.reset(); setNotice("تمت إضافة المادة الإعلانية.");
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
    try { await api(`/api/v1/advertising/campaigns/${id}/submit`, { method: "POST" }); setNotice("أُرسلت الحملة إلى المراجعة."); await loadWorkspace(); }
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
    <a className="back-core" href={coreAppUrl}>← العودة إلى أمال CORE</a>
    <section className="auth-card">
      <div className="brand-lockup"><span className="brand-mark">أ</span><span>أمال <b>ADVERTISING</b></span></div>
      <span className="eyebrow">مساحة الأعمال والإعلان</span><h1>اجعل نشاطك<br/><em>أقرب إلى الناس.</em></h1>
      <p>بوابة إدارة الحملات الإعلانية ومتابعة أدائها داخل منصة أمال.</p>
      <form onSubmit={signIn}>
        <label>رقم الهاتف أو البريد الإلكتروني<input value={identifier} onChange={event => setIdentifier(event.target.value)} required autoComplete="username"/></label>
        <label>كلمة المرور<input type="password" value={password} onChange={event => setPassword(event.target.value)} required autoComplete="current-password"/></label>
        <button type="submit" className="primary-button" disabled={busy}>{busy ? "جارٍ تسجيل الدخول…" : "دخول إلى مساحة الإعلانات"}</button>
      </form>
      {error && <p className="error-message" role="alert">{error}</p>}
      <small className="auth-footnote">يستخدم الدخول حساب أمال نفسه. يتطلب الدخول بالبريد ربط البريد بحساب موثّق.</small>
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
      <section className="welcome-panel"><div className="welcome-copy"><span className="eyebrow">مساحة مستقلة داخل أمال</span><h2>إعلانات تصنع<br/><em>فرصاً حقيقية.</em></h2><p>أنشئ حملاتك، جهّز موادك الإعلانية، وأرسلها للمراجعة وتابع نتائجها.</p></div><div className="welcome-visual" aria-hidden="true"><div className="visual-orbit orbit-one"/><div className="visual-orbit orbit-two"/><span>أ</span><small>REACH · CONNECT · GROW</small></div><div className="welcome-index">01 / ADVERTISING</div></section>
      {error && <div className="status-banner warning" role="alert">{error}</div>}
      {notice && <div className="status-banner info" role="status">{notice}</div>}
      {apiReady === false && <div className="status-banner warning" role="status">تعذر تحميل بيانات الإعلانات من الخادم.</div>}
      <div className="section-title-row"><div><span className="eyebrow">WORKSPACE</span><h2>{section === "overview" ? "ملخص نشاطك الإعلاني" : sections.find(item => item.id === section)?.label}</h2></div><button type="button" className="secondary-button" disabled={loading} onClick={() => void loadWorkspace()}>{loading ? "جارٍ التحديث…" : "تحديث البيانات"}</button></div>
      {section === "overview" && <>
        <section className="metrics-grid">
          <article className="metric-card"><span>الحملات</span><strong>{campaigns.length}</strong><small>إجمالي حملات حسابك</small></article>
          <article className="metric-card"><span>مرات الظهور</span><strong>{totals.impressions.toLocaleString("ar-DZ")}</strong><small>الأحداث المسجلة</small></article>
          <article className="metric-card"><span>النقرات</span><strong>{totals.clicks.toLocaleString("ar-DZ")}</strong><small>الأحداث المسجلة</small></article>
          <article className="metric-card"><span>بانتظار المراجعة</span><strong>{campaigns.filter(item => item.status === "pending_review").length}</strong><small>حملات قيد المراجعة</small></article>
        </section>
        <section className="content-panel"><div className="panel-heading"><div><span className="eyebrow">LATEST CAMPAIGNS</span><h2>أحدث الحملات</h2></div></div><CampaignTable items={campaigns.slice(0,5)} onSelect={id => { void loadCreatives(id); setSection("creatives"); }}/></section>
      </>}
      {section === "campaigns" && <section className="content-panel">
        <div className="panel-heading"><div><span className="eyebrow">CAMPAIGN CENTER</span><h2>إنشاء حملة وإدارتها</h2></div></div>
        <form className="data-form" onSubmit={createCampaign}>
          <label>اسم الحملة<input name="name" required minLength={3} maxLength={120}/></label>
          <label>الهدف<select name="objective"><option value="awareness">زيادة الوعي</option><option value="traffic">زيارات</option><option value="leads">عملاء محتملون</option></select></label>
          <label>الميزانية المخططة (دج)<input name="budget" type="number" min="0" step="0.01" required/></label>
          <label>تاريخ البداية<input name="startsAt" type="datetime-local" required/></label>
          <label>تاريخ النهاية<input name="endsAt" type="datetime-local" required/></label>
          <button type="submit" className="primary-button" disabled={busy}>إنشاء مسودة الحملة</button>
        </form>
        <CampaignTable items={campaigns} onSelect={id => { void loadCreatives(id); setSection("creatives"); }}/>
      </section>}
      {section === "creatives" && <section className="content-panel">
        <div className="panel-heading"><div><span className="eyebrow">CREATIVE LIBRARY</span><h2>المواد الإعلانية</h2></div></div>
        <label className="field-inline">اختر الحملة<select value={selectedId} onChange={event => void loadCreatives(event.target.value)}><option value="">اختر حملة</option>{campaigns.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        {selectedCampaign && <><p className="muted-copy">حالة الحملة: {statusLabels[selectedCampaign.status] ?? selectedCampaign.status}</p>
          <form className="data-form" onSubmit={addCreative}>
            <label>عنوان المادة<input name="title" required minLength={2} maxLength={120}/></label>
            <label>معرّف الأصل الإعلامي<input name="assetId" required maxLength={160}/></label>
            <label>رابط الوجهة (HTTPS)<input name="destinationUrl" type="url" required placeholder="https://example.com"/></label>
            <button type="submit" className="primary-button" disabled={busy || !["draft","rejected"].includes(selectedCampaign.status)}>إضافة المادة</button>
          </form>
          <div className="table-wrap"><table><thead><tr><th>العنوان</th><th>الحالة</th><th>ملاحظات المراجعة</th></tr></thead><tbody>{creatives.map(item => <tr key={item.id}><td>{item.title}</td><td>{statusLabels[item.status] ?? item.status}</td><td>{item.review_note || "—"}</td></tr>)}{creatives.length === 0 && <tr><td colSpan={3}>لا توجد مواد لهذه الحملة.</td></tr>}</tbody></table></div>
          <button type="button" className="primary-button" disabled={busy || creatives.length === 0 || !["draft","rejected"].includes(selectedCampaign.status)} onClick={() => void submitCampaign(selectedCampaign.id)}>إرسال الحملة للمراجعة</button>
        </>}
      </section>}
      {section === "reports" && <section className="content-panel"><div className="panel-heading"><div><span className="eyebrow">PERFORMANCE</span><h2>تقارير الحملات</h2></div></div>
        <label className="field-inline">الحملة<select value={selectedId} onChange={event => updateSelectedId(event.target.value)}><option value="">اختر حملة</option>{campaigns.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        {selectedCampaign && <><p className="muted-copy">{selectedCampaign.name} · {statusLabels[selectedCampaign.status] ?? selectedCampaign.status}</p>
          <div className="metrics-grid"><article className="metric-card"><span>مرات الظهور</span><strong>{(selectedReport?.events.filter(item => item.event_type === "impression").reduce((n,item) => n + item.total,0) ?? 0).toLocaleString("ar-DZ")}</strong></article><article className="metric-card"><span>النقرات</span><strong>{(selectedReport?.events.filter(item => item.event_type === "click").reduce((n,item) => n + item.total,0) ?? 0).toLocaleString("ar-DZ")}</strong></article></div>
          <div className="table-wrap"><table><thead><tr><th>الحدث</th><th>المساحة</th><th>العدد</th></tr></thead><tbody>{selectedReport?.events.map((item,index) => <tr key={index}><td>{item.event_type === "impression" ? "ظهور" : "نقرة"}</td><td>{item.surface === "core" ? "CORE" : "Reels"}</td><td>{item.total}</td></tr>)}</tbody></table></div>
        </>}
      </section>}
      {section === "review" && isAdmin && <section className="content-panel"><div className="panel-heading"><div><span className="eyebrow">OWNER REVIEW</span><h2>الحملات المنتظرة</h2></div></div>
        <div className="table-wrap"><table><thead><tr><th>الحملة</th><th>الهدف</th><th>المواد الإبداعية</th><th>الميزانية</th><th>الإجراء</th></tr></thead><tbody>{reviewQueue.map(item => <tr key={item.id}><td>{item.name}<small className="table-subtitle">{date(item.created_at)} · المعلن {item.owner_id}</small></td><td>{item.objective}</td><td><b>{item.creative_count}</b>{item.creatives.map(creative=><small className="table-subtitle" key={creative.id}>{creative.title} · {creative.asset_id} · <a href={creative.destination_url} target="_blank" rel="noopener noreferrer">الوجهة</a></small>)}</td><td>{money(item.budget_minor)}</td><td><div className="action-row"><button type="button" disabled={busy||item.creative_count<1||item.creatives.length!==item.creative_count} onClick={() => void reviewCampaign(item.id,"approve")}>موافقة</button><button type="button" disabled={busy} onClick={() => void reviewCampaign(item.id,"reject")}>رفض</button></div></td></tr>)}{reviewQueue.length === 0 && <tr><td colSpan={5}>لا توجد حملات تنتظر المراجعة.</td></tr>}</tbody></table></div>
      </section>}
      {section === "settings" && <section className="content-panel"><div className="panel-heading"><div><span className="eyebrow">ACCOUNT</span><h2>بيانات الحساب والصلاحيات</h2></div></div><dl className="account-details"><dt>الاسم</dt><dd>{session.user.displayName || "—"}</dd><dt>رقم الهاتف</dt><dd>{session.user.phone}</dd><dt>معرّف الحساب</dt><dd>{session.user.id}</dd><dt>الأدوار</dt><dd>{session.user.roles.join(" · ") || "—"}</dd><dt>حالة الاتصال بالخادم</dt><dd>{apiReady === true ? "متصل" : "غير متصل"}</dd></dl><p className="muted-copy">إدارة الصلاحيات والتحقق من هوية المالك تتم من الخادم، ولا يمكن تغييرها من هذه الشاشة.</p></section>}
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
