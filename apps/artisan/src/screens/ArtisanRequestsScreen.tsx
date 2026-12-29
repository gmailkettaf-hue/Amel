import type { FormEvent } from "react";
import type { RequestRow, Service } from "../types";

type Props = {
  className: string;
  requests: RequestRow[];
  services: Service[];
  busy: boolean;
  requestCommuneFilter: string;
  onRequestCommuneFilterChange: (value: string) => void;
  quoteAmount: Record<string, string>;
  onQuoteAmountChange: (id: string, value: string) => void;
  quoteDays: Record<string, string>;
  onQuoteDaysChange: (id: string, value: string) => void;
  quoteText: Record<string, string>;
  onQuoteTextChange: (id: string, value: string) => void;
  onRefresh: () => void;
  onSubmitQuote: (event: FormEvent<HTMLFormElement>, id: string) => void;
  onUpdateService: (id: string, status: "in_progress") => void;
};

export default function ArtisanRequestsScreen(props: Props) {
  const { className, requests, services, busy, requestCommuneFilter, onRequestCommuneFilterChange, quoteAmount, onQuoteAmountChange, quoteDays, onQuoteDaysChange, quoteText, onQuoteTextChange, onRefresh, onSubmitQuote, onUpdateService } = props;
  return <>
<section id="requests" className={className}><div className="section-head"><div><h2>طلبات الزبائن المتاحة ({requests.length})</h2><p className="muted">تظهر الطلبات المفتوحة فقط؛ أرسل عرضاً مناسباً لكل طلب.</p></div><button type="button" className="ghost" onClick={onRefresh}>تحديث</button></div><label className="filter-field">تصفية حسب البلدية<input value={requestCommuneFilter} onChange={e=>onRequestCommuneFilterChange(e.target.value)} placeholder="اسم البلدية"/></label>{requests.filter(r=>!requestCommuneFilter.trim()||r.commune.toLocaleLowerCase("ar").includes(requestCommuneFilter.trim().toLocaleLowerCase("ar"))).map(r=><article className="request-card" key={r.id}><div><b>{r.title}</b><p>{r.description}</p><small>{r.commune} · {new Date(r.created_at).toLocaleDateString("ar-DZ")}</small></div><form onSubmit={e=>onSubmitQuote(e,r.id)}><label>عرض السعر بالدينار<input required type="number" min="0" value={quoteAmount[r.id]??""} onChange={e=>onQuoteAmountChange(r.id,e.target.value)}/></label><label>مدة الإنجاز (أيام)<input type="number" min="1" max="365" value={quoteDays[r.id]??""} onChange={e=>onQuoteDaysChange(r.id,e.target.value)}/></label><label>ملاحظة<input value={quoteText[r.id]??""} onChange={e=>onQuoteTextChange(r.id,e.target.value)}/></label><button type="submit" className="primary" disabled={busy||quoteAmount[r.id]==null||quoteAmount[r.id]===""||Number(quoteAmount[r.id])<0||(quoteDays[r.id]!==""&&Number(quoteDays[r.id])<1)}>إرسال العرض</button></form></article>)}{!requests.filter(r=>!requestCommuneFilter.trim()||r.commune.toLocaleLowerCase("ar").includes(requestCommuneFilter.trim().toLocaleLowerCase("ar"))).length&&<p className="muted">{requests.length?"لا توجد طلبات في هذه البلدية.":"لا توجد طلبات متاحة حالياً."}</p>}</section><section id="services" className={"panel"+vc("requests")}><div className="section-head"><h2>الخدمات الجارية ({services.length})</h2><button type="button" className="ghost" onClick={()=>void load()}>تحديث</button></div>{services.map(v=><article className="request-card" key={v.id}><div><b>طلب خدمة #{v.request_id}</b><p>الحالة: {v.status}</p><small>تاريخ الإنشاء: {new Date(v.created_at).toLocaleDateString("ar-DZ")}</small></div>{v.status==="accepted"&&<button type="button" className="primary" disabled={busy} onClick={()=>onUpdateService(v.id,"in_progress")}>بدء التنفيذ</button>}</article>)}{!services.length&&<p className="muted">لا توجد خدمات مقبولة بعد.</p>}</section>
  </>;
}
