import { api, SupportCenter } from "@amal/ui";
import ArtisanPortfolioScreen from "./ArtisanPortfolioScreen";
import ArtisanRequestsScreen from "./ArtisanRequestsScreen";
import ArtisanNotificationsScreen from "./ArtisanNotificationsScreen";
import type { ArtisanDashboardState } from "../useArtisanDashboard";

type ArtisanDashboardViewProps = { dashboard: ArtisanDashboardState; coreAppUrl: string };

/** Renders the artisan workspace from its dashboard state. */
export default function ArtisanDashboardView({ dashboard, coreAppUrl }: ArtisanDashboardViewProps) {
  const {
    view,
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
return <main className="amal dashboard" dir="rtl"><header className="topbar"><a className="brand" href="#home" onClick={e=>{e.preventDefault();go("home");}}>أمال<span>.</span></a><nav className="dashboard-nav"><a href="#portfolio" onClick={e=>{e.preventDefault();go("portfolio");}}>المجتمع والأعمال</a><a href="#messages" onClick={e=>{e.preventDefault();go("messages");}}>الرسائل</a><a href="#notifications" onClick={e=>{e.preventDefault();go("notifications");}}>الإشعارات</a><a href="#requests" onClick={e=>{e.preventDefault();go("requests");}}>فرص العمل</a><a href="#profile" onClick={e=>{e.preventDefault();go("profile");}}>ملفي</a></nav><button type="button" className="ghost" onClick={()=>void signOut()}>تسجيل الخروج</button></header><nav className="artisan-mobile-nav" aria-label="التنقل في مساحة الحرفي"><a href="#portfolio" onClick={e=>{e.preventDefault();go("portfolio");}}><span aria-hidden="true">▦</span><small>أعمالي</small></a><a href="#messages" onClick={e=>{e.preventDefault();go("messages");}}><span aria-hidden="true">◌</span><small>الرسائل</small></a><a href="#notifications" onClick={e=>{e.preventDefault();go("notifications");}}><span aria-hidden="true">♢</span><small>التنبيهات</small></a><a href="#requests" onClick={e=>{e.preventDefault();go("requests");}}><span aria-hidden="true">⌑</span><small>الفرص</small></a><a href="#profile" onClick={e=>{e.preventDefault();go("profile");}}><span aria-hidden="true">◉</span><small>ملفي</small></a></nav><section id="home" className={"dash-hero"+vc("home")}><span className="eyebrow">AMAL · مساحة الحرفي</span><h1>{profile?`مرحباً، ${profile.displayName}`:"مرحباً بك في مجتمع أمال"}</h1><p>ابنِ حضورك المهني، شارك أعمالك، تواصل مع العملاء، وحوّل التفاعل إلى فرص عمل.</p><div className="creator-quick-actions"><a href="#portfolio" onClick={e=>{e.preventDefault();go("portfolio");}}>معرض أعمالي</a><a href="#messages" onClick={e=>{e.preventDefault();go("messages");}}>الرسائل الخاصة <span>{conversations.length}</span></a><a href="#notifications" onClick={e=>{e.preventDefault();go("notifications");}}>الإشعارات <span>{unreadNotificationCount}</span></a><a href="#requests" onClick={e=>{e.preventDefault();go("requests");}}>اكتشف فرص العمل</a></div><div className="availability-row"><span className={profile?.isAvailable?"availability-dot online":"availability-dot offline"}></span><b>{profile?.isAvailable?"متاح لاستقبال الطلبات":"متوقف عن استقبال الطلبات"}</b><button type="button" className="ghost" disabled={busy||!profile} onClick={()=>void toggleAvailability()}>{profile?.isAvailable?"إيقاف التوفر":"تفعيل التوفر"}</button></div></section><section className={"professional-cover"+vc("home")} aria-label="صفحتك المهنية"><div className="professional-banner"><span>صفحتك المهنية على أمال</span><span className="professional-banner-mark">أ</span></div><div className="professional-identity"><div className="professional-avatar" role="img" aria-label="الصورة الشخصية الافتراضية"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="16" r="9" fill="currentColor"/><path d="M7 43c1-10 7-16 17-16s16 6 17 16" fill="currentColor"/></svg></div><div className="professional-copy"><span className="eyebrow">الصفحة المهنية</span><h2>{profile?.displayName??"حساب الحرفي"}</h2><p>{profile?.bio||"أضف نبذة مهنية ليعرفك العملاء بشكل أفضل."}</p><small>{profile?.commune||"حدد بلديتك"} · {profile?.yearsExperience??0} سنوات خبرة</small></div><div className="professional-state"><span className={profile?.isAvailable?"availability-dot online":"availability-dot offline"}></span>{profile?.isAvailable?"متاح للعمل":"غير متاح حالياً"}</div></div><div className="professional-metrics"><div><strong>{offerings.length}</strong><span>خدمات منشورة</span></div><div><strong>{requests.length}</strong><span>طلبات مفتوحة</span></div><div><strong>{services.length}</strong><span>خدمات جارية</span></div></div><div className="professional-services"><div className="professional-services-head"><h3>الخدمات المعروضة للعملاء</h3><a href="#profile" onClick={e=>{e.preventDefault();go("profile");}}>تحديث ملفك وخدماتك</a></div><div className="professional-service-grid">{offerings.slice(0,3).map(item=><article className="professional-service" key={item.id}><span className="service-mark">خ</span><div><b>{item.title}</b><p>{item.description||"خدمة مهنية متاحة عبر أمال"}</p><small>{item.priceMin!=null?`ابتداءً من ${item.priceMin} دج`:"السعر حسب الاتفاق"}</small></div></article>)}{!offerings.length&&<p className="muted">أضف خدماتك لتظهر هنا في صفحتك المهنية.</p>}</div></div></section>{busy&&!profile&&<p className="muted" role="status" aria-live="polite">جارٍ تحميل بيانات لوحة الحرفي…</p>}{error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}<ArtisanRequestsScreen className={"panel"+vc("requests")} requests={requests} services={services} busy={busy} requestCommuneFilter={requestCommuneFilter} onRequestCommuneFilterChange={setRequestCommuneFilter} quoteAmount={quoteAmount} onQuoteAmountChange={(id,value)=>setQuoteAmount(current=>({...current,[id]:value}))} quoteDays={quoteDays} onQuoteDaysChange={(id,value)=>setQuoteDays(current=>({...current,[id]:value}))} quoteText={quoteText} onQuoteTextChange={(id,value)=>setQuoteText(current=>({...current,[id]:value}))} onRefresh={()=>void load()} onSubmitQuote={(event,id)=>void submitQuote(event,id)} onUpdateService={(id,status)=>void updateService(id,status)} /><ArtisanNotificationsScreen className={"panel"+vc("notifications")} notifications={notifications} onRefresh={()=>void load()} onMarkRead={id=>void markNotificationRead(id)} /><section id="messages" className={"panel"+vc("messages")}><div className="section-head"><h2>الرسائل الخاصة والمحادثات ({conversations.length})</h2><button type="button" className="ghost" onClick={()=>void load()}>تحديث</button></div><div className="conversation-list">{conversations.map(c=><button type="button" className={activeConversation===c.id?"conversation-item active":"conversation-item"} key={c.id} onClick={()=>void openConversation(c.id)}>{c.request_id?`طلب #${c.request_id.slice(-8)}`:"محادثة مباشرة"}</button>)}</div>{activeConversation&&<div className="chat-panel"><div className="chat-messages">{messages.map(m=><article className={m.sender_id===session.user.id?"chat-message mine":"chat-message"} key={m.id}><p>{m.body}</p><small>{new Date(m.created_at).toLocaleString("ar-DZ")}</small></article>)}</div><form className="chat-compose" onSubmit={sendMessage}><input aria-label="رسالتك" maxLength={4000} value={messageBody} onChange={e=>{messageDraftVersionRef.current+=1;setMessageBody(e.target.value);}} placeholder="اكتب رسالتك…"/><button type="submit" className="primary" disabled={busy||!messageBody.trim()}>إرسال</button></form></div>}{!conversations.length&&<p className="muted">لا توجد محادثات بعد. يمكن للزبون بدء المحادثة بعد قبول العرض.</p>}</section><ArtisanPortfolioScreen className={"panel"+vc("portfolio")} portfolio={portfolio} busy={busy} onRefresh={()=>void load()} onUpdate={(item,patch)=>void updatePortfolioItem(item,patch)} onDelete={item=>void deletePortfolioItem(item)} /><div className={"dash-grid"+vc("profile")}><section id="profile" className="panel"><h2>الملف المهني</h2><p className="muted">حالة الاعتماد: {profile?.approvalStatus==="approved"?"معتمد":profile?.approvalStatus==="rejected"?"مرفوض ويحتاج إلى تعديل":"قيد المراجعة"}</p>{profile?.approvalStatus==="pending"&&<p className="notice">ملفك غير ظاهر في نتائج البحث حتى يراجعه المشرف.</p>}{profile?.approvalStatus==="rejected"&&<><p className="error">سبب الرفض: {profile.approvalReason||"يرجى استكمال بيانات الملف."}</p><button type="button" className="primary" disabled={busy} onClick={()=>void submitForReview()}>إعادة إرسال الملف للمراجعة</button></>}<form onSubmit={save}><label>الاسم المهني<input required minLength={2} maxLength={80} value={displayName} onChange={e=>setDisplayName(e.target.value)}/></label><label>البلدية<input required minLength={2} maxLength={100} value={commune} onChange={e=>setCommune(e.target.value)}/></label><label>نبذة عنك<textarea value={bio} onChange={e=>setBio(e.target.value)}/></label><label>سنوات الخبرة<input type="number" min="0" max="60" value={years} onChange={e=>setYears(e.target.value)}/></label><button type="submit" className="primary" disabled={busy}>حفظ الملف</button></form></section><section className="panel"><h2>إضافة خدمة</h2><form onSubmit={add}><label>التصنيف<select required value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">اختر تصنيفاً</option>{categories.map(c=><option key={c.id} value={c.id}>{c.nameAr}</option>)}</select></label><label>اسم الخدمة<input required minLength={3} value={title} onChange={e=>setTitle(e.target.value)}/></label><label>التفاصيل<textarea maxLength={1000} value={description} onChange={e=>setDescription(e.target.value)}/></label><div className="price-fields"><label>السعر الابتدائي (دج)<input type="number" min="0" value={priceMin} onChange={e=>setPriceMin(e.target.value)}/></label><label>السعر الأعلى (دج)<input type="number" min="0" value={priceMax} onChange={e=>setPriceMax(e.target.value)}/></label></div><button type="submit" className="primary" disabled={busy||!categoryId||!title.trim()||(priceMax!==""&&(priceMin===""||Number(priceMax)<Number(priceMin)))}>نشر الخدمة</button></form><div className="offerings"><h3>خدماتك المنشورة ({offerings.length})</h3>{offerings.map(o=><article className="offering" key={o.id}><div><b>{o.title}</b><p>{o.description}</p><small>{o.priceMin!=null?`ابتداءً من ${o.priceMin} دج`:"السعر حسب الاتفاق"}{o.priceMax!=null?` · حتى ${o.priceMax} دج`:""}</small></div><button type="button" className="danger" disabled={busy} onClick={()=>remove(o.id)}>إلغاء النشر</button></article>)}{!offerings.length&&<p className="muted">لم تضف خدمات بعد.</p>}</div></section></div>{session&&<SupportCenter request={api} />}<nav className="mobile-bottom-nav" aria-label="التنقل الرئيسي"><a href="#home" onClick={e=>{e.preventDefault();go("home");}}><span aria-hidden="true">⌂</span>الرئيسية</a><a href="#requests" onClick={e=>{e.preventDefault();go("requests");}}><span aria-hidden="true">▤</span>الطلبات</a><a href="#services" onClick={e=>{e.preventDefault();go("requests");}}><span aria-hidden="true">✓</span>الخدمات</a><a href="#messages" onClick={e=>{e.preventDefault();go("messages");}}><span aria-hidden="true">✉</span>الرسائل</a><a href="#profile" onClick={e=>{e.preventDefault();go("profile");}}><span aria-hidden="true">●</span>ملفي{unreadNotificationCount>0&&<span className="notification-count" aria-label={`${unreadNotificationCount} إشعارات غير مقروءة`}>{unreadNotificationCount>99?"99+":unreadNotificationCount}</span>}</a></nav></main>
}
