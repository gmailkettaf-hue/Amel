import { api, SupportCenter } from "@amal/ui";
import ArtisanPortfolioScreen from "./ArtisanPortfolioScreen";
import ArtisanRequestsScreen from "./ArtisanRequestsScreen";
import ArtisanNotificationsScreen from "./ArtisanNotificationsScreen";
import ArtisanHomeSection from "./ArtisanHomeSection";
import ArtisanMessagesSection from "./ArtisanMessagesSection";
import ArtisanProfileServicesSection from "./ArtisanProfileServicesSection";
import type { ArtisanDashboardState } from "../useArtisanDashboard";

type ArtisanDashboardViewProps = { dashboard: ArtisanDashboardState; coreAppUrl: string };

/** Renders the artisan workspace from its dashboard state. */
export default function ArtisanDashboardView({ dashboard, coreAppUrl }: ArtisanDashboardViewProps) {
  const {
    session,
    notifications,
    unreadNotificationCount,
    conversations,
    messages,
    activeConversation,
    messageBody,
    profile,
    offerings,
    portfolio,
    categories,
    requests,
    services,
    categoryId,
    title,
    description,
    priceMin,
    priceMax,
    requestCommuneFilter,
    displayName,
    commune,
    bio,
    years,
    quoteAmount,
    quoteDays,
    quoteText,
    error,
    notice,
    busy,
    setMessageBody,
    setCategoryId,
    setTitle,
    setDescription,
    setPriceMin,
    setPriceMax,
    setRequestCommuneFilter,
    setDisplayName,
    setCommune,
    setBio,
    setYears,
    setQuoteAmount,
    setQuoteDays,
    setQuoteText,
    messageDraftVersionRef,
    load,
    markNotificationRead,
    openConversation,
    sendMessage,
    signOut,
    submitForReview,
    save,
    toggleAvailability,
    add,
    remove,
    updateService,
    updatePortfolioItem,
    deletePortfolioItem,
    submitQuote,
    go,
    vc
  } = dashboard;

  if(!session)return <main className="amal dashboard" dir="rtl"><header className="topbar"><a className="brand" href={coreAppUrl}>أمال<span>.</span></a><span>بوابة الحرفي</span></header><section className="auth-wrap"><div className="panel auth-panel"><span className="eyebrow">بوابة الدخول الموحدة</span><h1>مساحتك المهنية تبدأ هنا.</h1><p>تسجيل الدخول وإنشاء الحساب يتمان حصرياً من أمال Core.</p><a className="primary" href={`${coreAppUrl}?returnTo=${encodeURIComponent(window.location.href)}`}>المتابعة إلى تسجيل الدخول</a>{error&&<p className="error" role="alert">{error}</p>}</div></section></main>;
return <main className="amal dashboard" dir="rtl"><header className="topbar"><a className="brand" href="#home" onClick={e=>{e.preventDefault();go("home");}}>أمال<span>.</span></a><nav className="dashboard-nav"><a href="#portfolio" onClick={e=>{e.preventDefault();go("portfolio");}}>المجتمع والأعمال</a><a href="#messages" onClick={e=>{e.preventDefault();go("messages");}}>الرسائل</a><a href="#notifications" onClick={e=>{e.preventDefault();go("notifications");}}>الإشعارات</a><a href="#requests" onClick={e=>{e.preventDefault();go("requests");}}>فرص العمل</a><a href="#profile" onClick={e=>{e.preventDefault();go("profile");}}>ملفي</a></nav><button type="button" className="ghost" onClick={()=>void signOut()}>تسجيل الخروج</button></header><nav className="artisan-mobile-nav" aria-label="التنقل في مساحة الحرفي"><a href="#portfolio" onClick={e=>{e.preventDefault();go("portfolio");}}><span aria-hidden="true">▦</span><small>أعمالي</small></a><a href="#messages" onClick={e=>{e.preventDefault();go("messages");}}><span aria-hidden="true">◌</span><small>الرسائل</small></a><a href="#notifications" onClick={e=>{e.preventDefault();go("notifications");}}><span aria-hidden="true">♢</span><small>التنبيهات</small></a><a href="#requests" onClick={e=>{e.preventDefault();go("requests");}}><span aria-hidden="true">⌑</span><small>الفرص</small></a><a href="#profile" onClick={e=>{e.preventDefault();go("profile");}}><span aria-hidden="true">◉</span><small>ملفي</small></a></nav><ArtisanHomeSection dashboard={dashboard} />{busy&&!profile&&<p className="muted" role="status" aria-live="polite">جارٍ تحميل بيانات لوحة الحرفي…</p>}{error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}<ArtisanRequestsScreen className={"panel"+vc("requests")} requests={requests} services={services} busy={busy} requestCommuneFilter={requestCommuneFilter} onRequestCommuneFilterChange={setRequestCommuneFilter} quoteAmount={quoteAmount} onQuoteAmountChange={(id,value)=>setQuoteAmount(current=>({...current,[id]:value}))} quoteDays={quoteDays} onQuoteDaysChange={(id,value)=>setQuoteDays(current=>({...current,[id]:value}))} quoteText={quoteText} onQuoteTextChange={(id,value)=>setQuoteText(current=>({...current,[id]:value}))} onRefresh={()=>void load()} onSubmitQuote={(event,id)=>void submitQuote(event,id)} onUpdateService={(id,status)=>void updateService(id,status)} /><ArtisanNotificationsScreen className={"panel"+vc("notifications")} notifications={notifications} onRefresh={()=>void load()} onMarkRead={id=>void markNotificationRead(id)} /><ArtisanMessagesSection dashboard={dashboard} /><ArtisanPortfolioScreen className={"panel"+vc("portfolio")} portfolio={portfolio} busy={busy} onRefresh={()=>void load()} onUpdate={(item,patch)=>void updatePortfolioItem(item,patch)} onDelete={item=>void deletePortfolioItem(item)} /><ArtisanProfileServicesSection dashboard={dashboard} />{session&&<SupportCenter request={api} />}<nav className="mobile-bottom-nav" aria-label="التنقل الرئيسي"><a href="#home" onClick={e=>{e.preventDefault();go("home");}}><span aria-hidden="true">⌂</span>الرئيسية</a><a href="#requests" onClick={e=>{e.preventDefault();go("requests");}}><span aria-hidden="true">▤</span>الطلبات</a><a href="#services" onClick={e=>{e.preventDefault();go("requests");}}><span aria-hidden="true">✓</span>الخدمات</a><a href="#messages" onClick={e=>{e.preventDefault();go("messages");}}><span aria-hidden="true">✉</span>الرسائل</a><a href="#profile" onClick={e=>{e.preventDefault();go("profile");}}><span aria-hidden="true">●</span>ملفي{unreadNotificationCount>0&&<span className="notification-count" aria-label={`${unreadNotificationCount} إشعارات غير مقروءة`}>{unreadNotificationCount>99?"99+":unreadNotificationCount}</span>}</a></nav></main>
}
