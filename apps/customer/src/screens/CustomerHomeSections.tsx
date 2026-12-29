import type { CustomerDashboardState } from "../useCustomerDashboard";

type Props = { dashboard: CustomerDashboardState; coreAppUrl: string };

export default function CustomerHomeSections({ dashboard, coreAppUrl }: Props) {
  const { session, view, requests, quotes, services, reviews, reviewRatings, reviewComments, commune, busy, requestsLoading, notice, setReviewRatings, setReviewComments, loadRequests, startConversation, completeService, submitReview, decide, go, isCustomer } = dashboard;
  return (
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
  );
}
