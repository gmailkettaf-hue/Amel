import type { CustomerDashboardState } from "../useCustomerDashboard";

type Props = { dashboard: CustomerDashboardState };

export default function CustomerRequestSection({ dashboard }: Props) {
  const { view, categories, categoryId, requestTitle, requestDescription, requestCommune, busy, setCategoryId, setRequestTitle, setRequestDescription, setRequestCommune, createRequest, isCustomer } = dashboard;
  return (
  <section className={"section "+(view==="request"?"":"app-view-hidden")}>
   <div className="section-head"><div><span className="eyebrow">طلب جديد</span><h2>اشرح لنا ما تحتاجه</h2></div></div>
   <div className="account-card request-card">{isCustomer?<form onSubmit={createRequest}><label>نوع الخدمة<select required value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">اختر التصنيف</option>{categories.map(c=><option key={c.id} value={c.id}>{c.nameAr}</option>)}</select></label><label>عنوان الطلب<input required minLength={4} maxLength={120} value={requestTitle} onChange={e=>setRequestTitle(e.target.value)} placeholder="مثلاً: إصلاح تسرب ماء"/></label><label>التفاصيل<textarea required minLength={10} maxLength={3000} value={requestDescription} onChange={e=>setRequestDescription(e.target.value)}/></label><label>البلدية<input required minLength={2} value={requestCommune} onChange={e=>setRequestCommune(e.target.value)} placeholder="بلدية التدخل"/></label><p className="request-draft-status" role="status">تُحفظ مسودتك تلقائياً على هذا الجهاز لهذا الحساب.</p><button type="submit" className="primary" disabled={busy||!categoryId}>إرسال الطلب</button></form>:<p>سجّل الدخول بحساب زبون لتتمكن من إرسال طلب خدمة ومتابعته.</p>}</div>
  </section>
  );
}
