import { api, SupportCenter } from "@amal/ui";
import CustomerNotificationsScreen from "./CustomerNotificationsScreen";
import type { View } from "../types";
import type { CustomerDashboardState } from "../useCustomerDashboard";

const tabs: Array<{ view: View; label: string; icon: string }> = [
  { view: "home", label: "الرئيسية", icon: "⌂" },
  { view: "explore", label: "اكتشف", icon: "⌕" },
  { view: "request", label: "طلب خدمة", icon: "＋" },
  { view: "messages", label: "الرسائل", icon: "✉" },
  { view: "account", label: "حسابي", icon: "●" },
];

type CustomerDashboardViewProps = { dashboard: CustomerDashboardState; coreAppUrl: string };

export default function CustomerDashboardView({ dashboard, coreAppUrl }: CustomerDashboardViewProps) {
  const {
    session,
    view,
    categories,
    categoryId,
    items,
    requests,
    quotes,
    services,
    reviews,
    reviewRatings,
    reviewComments,
    notifications,
    unreadNotificationCount,
    addresses,
    preferredLanguage,
    customerBio,
    addressLabel,
    addressCommune,
    addressLine,
    conversations,
    hiddenConversations,
    showHiddenConversations,
    favoriteArtisanIds,
    messages,
    activeConversation,
    messageBody,
    query,
    commune,
    searchCategoryId,
    directoryCategoryId,
    hasSearched,
    requestTitle,
    requestDescription,
    requestCommune,
    requestDraftOwner,
    busy,
    requestsLoading,
    error,
    notice,
    setSession,
    setView,
    setCategories,
    setCategoryId,
    setItems,
    setRequests,
    setQuotes,
    setServices,
    setReviews,
    setReviewRatings,
    setReviewComments,
    setNotifications,
    setUnreadNotificationCount,
    setAddresses,
    setPreferredLanguage,
    setCustomerBio,
    setAddressLabel,
    setAddressCommune,
    setAddressLine,
    setConversations,
    setHiddenConversations,
    setShowHiddenConversations,
    setFavoriteArtisanIds,
    setMessages,
    setActiveConversation,
    setMessageBody,
    setQuery,
    setCommune,
    setSearchCategoryId,
    setDirectoryCategoryId,
    setHasSearched,
    setRequestTitle,
    setRequestDescription,
    setRequestCommune,
    setRequestDraftOwner,
    setBusy,
    setRequestsLoading,
    setError,
    setNotice,
    messageDraftVersionRef,
    loadRequests,
    loadProfile,
    loadAddresses,
    loadNotifications,
    saveCustomerProfile,
    createAddress,
    setDefaultAddress,
    deleteAddress,
    markNotificationRead,
    loadConversations,
    loadFavorites,
    toggleFavorite,
    loadHiddenConversations,
    hideConversation,
    restoreConversation,
    toggleHiddenConversationView,
    startConversation,
    openConversation,
    sendMessage,
    loadQuotes,
    completeService,
    submitReview,
    decide,
    search,
    searchByCategory,
    createRequest,
    signOut,
    go,
    categoryPhotoPosition,
    isCustomer,
    renderArtisan
  } = dashboard;

  return <main className="amal app-shell" dir="rtl">
  <header className="topbar">
   <button type="button" className="brand" onClick={()=>go("home")}>أمال<span>.</span></button>
   <nav className="app-tabs" aria-label="التنقل الرئيسي">{tabs.map(t=><button type="button" key={t.view} className={view===t.view?"app-tab active":"app-tab"} aria-current={view===t.view?"page":undefined} onClick={()=>go(t.view)}>{t.label}</button>)}</nav>
   <div className="topbar-actions">
    <span className="location">سطيف</span>
    <button type="button" className="icon-button" aria-label={`الإشعارات${unreadNotificationCount>0?` (${unreadNotificationCount} غير مقروءة)`:""}`} onClick={()=>go("notifications")}><span aria-hidden="true">♢</span>{unreadNotificationCount>0&&<span className="notification-count">{unreadNotificationCount>99?"99+":unreadNotificationCount}</span>}</button>
   </div>
  </header>

  {error&&<p className="error app-banner" role="alert">{error}</p>}
  {notice&&<p className="notice app-banner" role="status">{notice}</p>}

  <div className={view==="home"?"app-view":"app-view-hidden"}><>
   <section className="customer-hero" aria-labelledby="customer-hero-title">
    <div className="customer-hero-copy">
     <span className="eyebrow">AMAL · سطيف</span>
     <h1 id="customer-hero-title">{isCustomer?`أهلاً ${session?.user.displayName}`:<>المهارة المحلية، <em>أقرب إليك.</em></>}</h1>
     <p>{isCustomer?"تابع طلباتك وعروض الحرفيين وخدماتك الجارية من مكان واحد.":"اكتشف صُنّاع المهارة في منطقتك، شاهد أعمالهم، وتواصل معهم مباشرة."}</p>
     <div className="customer-hero-actions"><button type="button" className="primary" onClick={()=>go("explore")}>اكتشف الحرفيين <span aria-hidden="true">←</span></button><button type="button" className="customer-hero-secondary" onClick={()=>go("request")}>اطلب خدمة جديدة</button></div>
    </div>
    <div className="customer-hero-art" aria-hidden="true"><div className="customer-hero-orbit"></div><div className="customer-hero-monogram">أ</div></div>
   </section>

   {!session?<div className="empty-state"><h2>سجّل الدخول لمتابعة طلباتك</h2><p className="muted">تسجيل الدخول وإنشاء الحساب يتمان من أمال Core.</p><a className="primary" href={`${coreAppUrl}?returnTo=${encodeURIComponent(window.location.href)}`}>المتابعة إلى تسجيل الدخول</a></div>:<>
    <section className="section">
     <div className="section-head"><div><span className="eyebrow">متابعة التنفيذ</span><h2>الخدمات الجارية</h2></div><button type="button" className="ghost" onClick={()=>void loadRequests()}>تحديث</button></div>
     {services.map(v=><article className="request-panel" key={v.id}><div className="request-summary"><div><b>الخدمة #{v.id}</b><p>حالة التنفيذ: {v.status}</p><small>آخر تحديث: {new Date(v.updated_at||v.created_at).toLocaleString("ar-DZ")}</small></div><span className="status">{v.status}</span></div>{v.status==="in_progress"&&<button type="button" className="primary small" disabled={busy} onClick={()=>void completeService(v.id)}>تأكيد إتمام الخدمة</button>}{v.status==="completed"&&(reviews.some(x=>x.service_id===v.id)?<p className="notice">تم إرسال تقييمك لهذه الخدمة.</p>:<form onSubmit={e=>void submitReview(e,v.id)}><label>تقييم الخدمة<select required value={reviewRatings[v.id]??""} onChange={e=>setReviewRatings(x=>({...x,[v.id]:e.target.value}))}><option value="">اختر التقييم</option><option value="5">5 - ممتاز</option><option value="4">4 - جيد جداً</option><option value="3">3 - جيد</option><option value="2">2 - مقبول</option><option value="1">1 - ضعيف</option></select></label><label>تعليق (اختياري)<textarea maxLength={1000} value={reviewComments[v.id]??""} onChange={e=>setReviewComments(x=>({...x,[v.id]:e.target.value}))}/></label><button type="submit" className="primary small" disabled={busy||!reviewRatings[v.id]}>إرسال التقييم</button></form>)}</article>)}
     {!services.length&&<p className="muted">لا توجد خدمات متفق عليها بعد.</p>}
    </section>

    <section className="section">
     <div className="section-head"><div><span className="eyebrow">طلباتي</span><h2>طلباتي والعروض</h2></div><button type="button" className="ghost" onClick={()=>void loadRequests()}>تحديث</button></div>
     {requestsLoading&&<p className="muted" role="status" aria-live="polite">جارٍ تحميل طلباتك وخدماتك…</p>}
     {requests.map(r=><article className="request-panel" key={r.id}><div className="request-summary"><div><b>{r.title}</b><p>{r.description}</p><small>{r.commune} · {new Date(r.created_at).toLocaleDateString("ar-DZ")}</small></div><span className="status">{r.status}</span></div><div className="quote-list"><b>عروض الحرفيين ({(quotes[r.id]??[]).length})</b>{(quotes[r.id]??[]).map(q=><div className="quote-row" key={q.id}><div><strong>{q.artisan_name??"حرفي على أمال"}</strong><small>{q.artisan_commune??"—"} · {q.estimated_days? q.estimated_days+" يوم":"المدة حسب الاتفاق"}</small><p>{q.description}</p></div><div className="quote-decision"><strong>{q.amount} دج</strong><span>{q.status}</span>{q.status==="pending"&&<><button type="button" className="primary small" disabled={busy||r.status==="accepted"} onClick={()=>void decide(q.id,"accepted")}>قبول العرض</button><button type="button" className="danger" disabled={busy} onClick={()=>void decide(q.id,"rejected")}>رفض</button></>}</div></div>)}{!(quotes[r.id]??[]).length&&<p className="muted">لم تصل عروض لهذا الطلب بعد.</p>}{r.status==="accepted"&&<button type="button" className="ghost" disabled={busy} onClick={()=>void startConversation(r.id)}>مراسلة الحرفي</button>}</div></article>)}
     {!requests.length&&!requestsLoading&&<div className="empty"><b>لم ترسل أي طلب بعد</b><p><button type="button" className="ghost" onClick={()=>go("request")}>أرسل طلبك الأول</button></p></div>}
    </section>
   </>}
  </></div>

  <section className={"section "+(view==="explore"?"":"app-view-hidden")}>
   {!directoryCategoryId?<>
    <div className="section-head"><div><span className="eyebrow">دليل الحرفيين</span><h2>اختر التخصص</h2><p className="muted">اختر المجال الذي تبحث عنه لعرض الحرفيين المتخصصين فيه.</p></div></div>
    <div className="category-grid">{categories.map((category,index)=><button type="button" className="category-tile" key={category.id} onClick={()=>{setDirectoryCategoryId(category.id);void searchByCategory(category.id);}}><span className="category-tile-photo" role="img" aria-label={`صورة تمثل تخصص ${category.nameAr}`} style={{backgroundPosition:categoryPhotoPosition(category.nameAr,index)}}/><span className="category-tile-copy"><strong>{category.nameAr}</strong><small>استكشف الحرفيين في هذا التخصص</small></span><span className="category-tile-arrow" aria-hidden="true">←</span></button>)}</div>
    {!categories.length&&<div className="empty"><b>جارٍ تحميل التخصصات أو لا توجد تخصصات مفعّلة.</b></div>}
    <div className="directory-search">
     <div className="section-head"><div><span className="eyebrow">بحث مباشر</span><h2>ابحث عن حرفي</h2></div></div>
     <form className="searchbar" onSubmit={search}><input aria-label="الخدمة أو اسم الحرفي" placeholder="ما الخدمة التي تحتاجها؟" value={query} onChange={e=>setQuery(e.target.value)}/><input aria-label="البلدية" placeholder="البلدية" value={commune} onChange={e=>setCommune(e.target.value)}/><select aria-label="التخصص" value={searchCategoryId} onChange={e=>setSearchCategoryId(e.target.value)}><option value="">كل التخصصات</option>{categories.map(c=><option key={c.id} value={c.id}>{c.nameAr}</option>)}</select><button type="submit" disabled={busy}>{busy?"جارٍ البحث…":"بحث"}</button></form>
     {hasSearched&&<><p className="result-count">عدد النتائج: {items.length}</p><div className="results">{items.map(renderArtisan)}</div>{!items.length&&<div className="empty"><b>لا توجد نتائج مطابقة</b></div>}</>}
    </div>
   </>:<>
    <div className="section-head category-results-head"><div><span className="eyebrow">التخصص المختار</span><h2>{categories.find(c=>c.id===searchCategoryId)?.nameAr??"الحرفيون"}</h2><p className="muted">الحرفيون المتخصصون في هذا المجال.</p></div><button type="button" className="ghost" onClick={()=>{setDirectoryCategoryId("");setSearchCategoryId("");setItems([]);setHasSearched(false);setQuery("");setCommune("");}}>العودة إلى التخصصات</button></div>
    <form className="searchbar" onSubmit={search}><input aria-label="اسم الحرفي أو الخدمة" placeholder="ابحث باسم الحرفي أو الخدمة" value={query} onChange={e=>setQuery(e.target.value)}/><input aria-label="البلدية" placeholder="تصفية حسب البلدية" value={commune} onChange={e=>setCommune(e.target.value)}/><button type="submit" disabled={busy}>{busy?"جارٍ البحث…":"بحث"}</button></form>
    {hasSearched&&<p className="result-count" aria-live="polite">عدد النتائج: {items.length}</p>}
    <div className="results">{items.map(renderArtisan)}</div>
    {hasSearched&&!items.length&&<div className="empty"><b>لا يوجد حرفيون في هذا التخصص حالياً</b><p>يمكنك العودة إلى التخصصات واختيار مجال آخر.</p></div>}
   </>}
  </section>

  <section className={"section "+(view==="request"?"":"app-view-hidden")}>
   <div className="section-head"><div><span className="eyebrow">طلب جديد</span><h2>اشرح لنا ما تحتاجه</h2></div></div>
   <div className="account-card request-card">{isCustomer?<form onSubmit={createRequest}><label>نوع الخدمة<select required value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">اختر التصنيف</option>{categories.map(c=><option key={c.id} value={c.id}>{c.nameAr}</option>)}</select></label><label>عنوان الطلب<input required minLength={4} maxLength={120} value={requestTitle} onChange={e=>setRequestTitle(e.target.value)} placeholder="مثلاً: إصلاح تسرب ماء"/></label><label>التفاصيل<textarea required minLength={10} maxLength={3000} value={requestDescription} onChange={e=>setRequestDescription(e.target.value)}/></label><label>البلدية<input required minLength={2} value={requestCommune} onChange={e=>setRequestCommune(e.target.value)} placeholder="بلدية التدخل"/></label><p className="request-draft-status" role="status">تُحفظ مسودتك تلقائياً على هذا الجهاز لهذا الحساب.</p><button type="submit" className="primary" disabled={busy||!categoryId}>إرسال الطلب</button></form>:<p>سجّل الدخول بحساب زبون لتتمكن من إرسال طلب خدمة ومتابعته.</p>}</div>
  </section>

  <CustomerNotificationsScreen className={"section "+(view==="notifications"?"":"app-view-hidden")} notifications={notifications} isSignedIn={!!session} onRefresh={()=>void loadNotifications()} onMarkRead={id=>void markNotificationRead(id)} /><section className={"section "+(view==="messages"?"":"app-view-hidden")}>
   <div className="section-head"><div><span className="eyebrow">تواصل مباشر</span><h2>محادثاتك مع الحرفيين</h2></div><div><button type="button" className="ghost" onClick={()=>void toggleHiddenConversationView()}>{showHiddenConversations?"عرض المحادثات":"المحادثات المخفية"}</button><button type="button" className="ghost" onClick={()=>void (showHiddenConversations?loadHiddenConversations():loadConversations())}>تحديث</button></div></div>
   {!session?<p className="muted">سجّل الدخول لعرض المحادثات.</p>:<>
    <div className="conversation-list">{(showHiddenConversations?hiddenConversations:conversations).map(c=><div className="conversation-item" key={c.id}><button type="button" className={activeConversation===c.id?"conversation-item active":"conversation-item"} onClick={()=>void openConversation(c.id)}>{c.request_id?`طلب #${c.request_id.slice(-8)}`:`محادثة مع ${c.artisan_name??"الحرفي"}`}</button>{showHiddenConversations?<button type="button" className="ghost" disabled={busy} onClick={()=>void restoreConversation(c.id)}>استعادة</button>:<button type="button" className="ghost" disabled={busy} onClick={()=>void hideConversation(c.id)}>إخفاء</button>}</div>)}</div>
    {activeConversation&&<div className="chat-panel"><div className="chat-messages">{messages.map(m=><article className={m.sender_id===session.user.id?"chat-message mine":"chat-message"} key={m.id}><p>{m.body}</p><small>{new Date(m.created_at).toLocaleString("ar-DZ")}</small></article>)}</div><form className="chat-compose" onSubmit={sendMessage}><input aria-label="رسالتك" maxLength={4000} value={messageBody} onChange={e=>{messageDraftVersionRef.current+=1;setMessageBody(e.target.value);}} placeholder="اكتب رسالتك…"/><button type="submit" className="primary" disabled={busy||!messageBody.trim()}>إرسال</button></form></div>}
   </>}
  </section>

  <section className={"account-section "+(view==="account"?"":"app-view-hidden")}>
   <div><span className="eyebrow">مساحة الزبون</span><h2>حسابك، وخدماتك في مكان واحد.</h2><p>تسجيل الدخول وإنشاء الحساب يتمان حصرياً من أمال Core.</p></div>
   <div className="account-card">{session?<><h3>مرحباً، {session.user.displayName}</h3><p>{session.user.phone}</p><button type="button" className="primary" onClick={()=>void signOut()}>تسجيل الخروج</button><div className="address-manager"><h3>تفضيلات حسابك</h3><form onSubmit={saveCustomerProfile}><label>لغة الواجهة<select value={preferredLanguage} onChange={e=>setPreferredLanguage(e.target.value as "ar"|"fr")}><option value="ar">العربية</option><option value="fr">Français</option></select></label><label>نبذة عنك<textarea maxLength={500} value={customerBio} onChange={e=>setCustomerBio(e.target.value)} placeholder="معلومات تساعد الحرفيين على فهم طلباتك"/></label><button type="submit" className="primary" disabled={busy}>حفظ التفضيلات</button></form><h3>عناوين الخدمة المحفوظة</h3>{addresses.map(address=><article className="address-row" key={address.id}><div><b>{address.label} · {address.commune}</b><p>{address.addressLine}</p>{address.isDefault&&<small>العنوان الافتراضي</small>}</div><div>{!address.isDefault&&<button type="button" className="ghost" disabled={busy} onClick={()=>void setDefaultAddress(address.id)}>تعيين افتراضي</button>}<button type="button" className="danger" disabled={busy} onClick={()=>void deleteAddress(address.id)}>حذف</button></div></article>)}<form onSubmit={createAddress}><label>تسمية العنوان<input required minLength={2} maxLength={40} value={addressLabel} onChange={e=>setAddressLabel(e.target.value)}/></label><label>البلدية<input required minLength={2} maxLength={100} value={addressCommune} onChange={e=>setAddressCommune(e.target.value)}/></label><label>العنوان التفصيلي<input required minLength={5} maxLength={250} value={addressLine} onChange={e=>setAddressLine(e.target.value)}/></label><button type="submit" className="primary" disabled={busy}>إضافة عنوان</button></form></div></>:<a className="primary" href={`${coreAppUrl}?returnTo=${encodeURIComponent(window.location.href)}`}>المتابعة إلى تسجيل الدخول في Core</a>}</div>
  </section>

  {session&&<SupportCenter request={api} />}

  <nav className="customer-mobile-nav app-bottom-nav" aria-label="التنقل السفلي">{tabs.map(t=><button type="button" key={t.view} className={view===t.view?"active":""} aria-current={view===t.view?"page":undefined} onClick={()=>go(t.view)}><span aria-hidden="true">{t.icon}</span><small>{t.label}</small></button>)}</nav>
  <footer>أمال © 2026 <span>من سطيف، لكل الجزائر.</span></footer>
 </main>;
}
