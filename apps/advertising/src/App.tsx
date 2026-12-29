import { useAdvertisingWorkspace } from "./useAdvertisingWorkspace";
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
  const {
    session,section,setSection,campaigns,reviewQueue,selectedId,creatives,busy,loading,error,notice,apiReady,isAdmin,
    selectedCampaign,selectedReport,totals,signOut,createCampaign,addCreative,loadWorkspace,loadCreatives,
    submitCampaign,reviewCampaign,updateSelectedId,
  } = useAdvertisingWorkspace();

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
