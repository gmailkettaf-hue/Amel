import { useEffect, useState, type FormEvent } from "react";
import { downloadApiBlob, safeHttpUrl } from "@amal/ui";
import type { Campaign, Creative, Report, ReviewCampaign, Section } from "../types";

import CampaignTable from "./CampaignTable";
import { date, money, statusLabels } from "./advertisingFormatters";

type Props = {
  section: Section;
  isAdmin: boolean;
  campaigns: Campaign[];
  reviewQueue: ReviewCampaign[];
  selectedId: string;
  selectedCampaign: Campaign | null;
  selectedReport: Report | undefined;
  creatives: Creative[];
  totals: { impressions: number; clicks: number };
  busy: boolean;
  uploadProgress: number;
  session: { user: { displayName?: string | null; phone?: string | null; id: string; roles: string[] } };
  apiReady: boolean | null;
  onCreateCampaign: (event: FormEvent<HTMLFormElement>) => void;
  onAddCreative: (event: FormEvent<HTMLFormElement>) => void;
  onLoadCreatives: (id: string) => void;
  onSelectCampaign: (id: string) => void;
  onOpenCampaign: (id: string) => void;
  onSubmitCampaign: (id: string) => void;
  onReviewCampaign: (id: string, decision: "approve" | "reject") => void;
};


function CreativeMediaPreview({ assetId, mediaType }: { assetId: string; mediaType?: "image" | "video" | null }) {
  const [source, setSource] = useState("");
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => () => {
    if (source) URL.revokeObjectURL(source);
  }, [source]);

  async function loadPreview() {
    setLoading(true);
    setFailed(false);
    try {
      const blob = await downloadApiBlob(`/api/v1/advertising/uploads/${assetId}/preview`);
      setSource(URL.createObjectURL(blob));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  if (!source) {
    return <button type="button" disabled={loading} onClick={() => void loadPreview()}>
      {loading ? "جار تحميل المعاينة…" : failed ? "إعادة محاولة المعاينة" : "معاينة الملف"}
    </button>;
  }
  return mediaType === "video"
    ? <video className="creative-preview" src={source} controls preload="metadata" />
    : <img className="creative-preview" src={source} alt="معاينة المادة الإعلانية" loading="lazy" />;
}

export default function AdvertisingWorkspaceSections(props: Props) {
  const {
    section, isAdmin, campaigns, reviewQueue, selectedId, selectedCampaign, selectedReport,
    creatives, totals, busy, uploadProgress, session, apiReady, onCreateCampaign, onAddCreative,
    onLoadCreatives, onSelectCampaign, onOpenCampaign, onSubmitCampaign, onReviewCampaign,
  } = props;

  return (
    <>
      {section === "overview" && <>
        <section className="metrics-grid">
          <article className="metric-card"><span>الحملات</span><strong>{campaigns.length}</strong><small>إجمالي حملات حسابك</small></article>
          <article className="metric-card"><span>مرات الظهور</span><strong>{totals.impressions.toLocaleString("ar-DZ")}</strong><small>الأحداث المسجلة</small></article>
          <article className="metric-card"><span>النقرات</span><strong>{totals.clicks.toLocaleString("ar-DZ")}</strong><small>الأحداث المسجلة</small></article>
          <article className="metric-card"><span>بانتظار المراجعة</span><strong>{campaigns.filter(item => item.status === "pending_review").length}</strong><small>حملات قيد المراجعة</small></article>
        </section>
        <section className="content-panel"><div className="panel-heading"><div><span className="eyebrow">LATEST CAMPAIGNS</span><h2>أحدث الحملات</h2></div></div><CampaignTable items={campaigns.slice(0,5)} onSelect={onOpenCampaign}/></section>
      </>}

      {section === "campaigns" && <section className="content-panel">
        <div className="panel-heading"><div><span className="eyebrow">CAMPAIGN CENTER</span><h2>إرسال طلب إعلان</h2></div></div>
        <form className="data-form" onSubmit={onCreateCampaign}>
          <label>اسم الحملة<input name="name" required minLength={3} maxLength={120}/></label>
          <label>الهدف<select name="objective"><option value="awareness">زيادة الوعي</option><option value="traffic">زيارات</option><option value="leads">عملاء محتملون</option></select></label>
          <label>الميزانية المخططة (دج)<input name="budget" type="number" min="0" step="0.01" required/></label>
          <label>تاريخ البداية<input name="startsAt" type="datetime-local" required/></label>
          <label>تاريخ النهاية<input name="endsAt" type="datetime-local" required/></label>
          <button type="submit" className="primary-button" disabled={busy}>إنشاء طلب الإعلان</button>
        </form>
        <CampaignTable items={campaigns} onSelect={onOpenCampaign}/>
      </section>}

      {section === "creatives" && <section className="content-panel">
        <div className="panel-heading"><div><span className="eyebrow">CREATIVE LIBRARY</span><h2>مواد الطلب الإعلاني</h2></div></div><p className="muted-copy">ارفع صورة JPEG أو PNG أو WebP حتى 10 ميغابايت، أو فيديو MP4 حتى 50 ميغابايت. مساحة التخزين محدودة من الخادم.</p>
        <label className="field-inline">اختر الحملة<select value={selectedId} onChange={event => onLoadCreatives(event.target.value)}><option value="">اختر حملة</option>{campaigns.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        {selectedCampaign && <><p className="muted-copy">حالة الحملة: {statusLabels[selectedCampaign.status] ?? selectedCampaign.status}</p>
          <form className="data-form" onSubmit={onAddCreative}>
            <label>عنوان المادة<input name="title" required minLength={2} maxLength={120}/></label>
            <label>ملف الإعلان<input name="asset" type="file" accept="image/jpeg,image/png,image/webp,video/mp4" required /></label>
            <label>رابط الوجهة (HTTPS)<input name="destinationUrl" type="url" required placeholder="https://example.com"/></label>
            <button type="submit" className="primary-button" disabled={busy || !["draft","rejected"].includes(selectedCampaign.status)}>رفع وإضافة المادة</button>
            {busy && uploadProgress > 0 ? <div className="upload-progress" role="status"><progress max="100" value={uploadProgress}/><span>{uploadProgress.toLocaleString("ar-DZ")}٪</span></div> : null}
          </form>
          <div className="table-wrap"><table><thead><tr><th>العنوان</th><th>الحالة</th><th>ملاحظات المراجعة</th></tr></thead><tbody>{creatives.map(item => <tr key={item.id}><td>{item.title}<CreativeMediaPreview assetId={item.asset_id} mediaType={item.media_type}/></td><td>{statusLabels[item.status] ?? item.status}</td><td>{item.review_note || "—"}</td></tr>)}{creatives.length === 0 && <tr><td colSpan={3}>لا توجد مواد لهذه الحملة.</td></tr>}</tbody></table></div>
          <button type="button" className="primary-button" disabled={busy || creatives.length === 0 || !["draft","rejected"].includes(selectedCampaign.status)} onClick={() => onSubmitCampaign(selectedCampaign.id)}>إرسال الحملة للمراجعة</button>
        </>}
      </section>}

      {section === "reports" && <section className="content-panel"><div className="panel-heading"><div><span className="eyebrow">PERFORMANCE</span><h2>تقارير الحملات</h2></div></div>
        <label className="field-inline">الحملة<select value={selectedId} onChange={event => onSelectCampaign(event.target.value)}><option value="">اختر حملة</option>{campaigns.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        {selectedCampaign && <><p className="muted-copy">{selectedCampaign.name} · {statusLabels[selectedCampaign.status] ?? selectedCampaign.status}</p>
          <div className="metrics-grid"><article className="metric-card"><span>مرات الظهور</span><strong>{(selectedReport?.events.filter(item => item.event_type === "impression").reduce((n,item) => n + item.total,0) ?? 0).toLocaleString("ar-DZ")}</strong></article><article className="metric-card"><span>النقرات</span><strong>{(selectedReport?.events.filter(item => item.event_type === "click").reduce((n,item) => n + item.total,0) ?? 0).toLocaleString("ar-DZ")}</strong></article></div>
          <div className="table-wrap"><table><thead><tr><th>الحدث</th><th>المساحة</th><th>العدد</th></tr></thead><tbody>{selectedReport?.events.map((item,index) => <tr key={index}><td>{item.event_type === "impression" ? "ظهور" : "نقرة"}</td><td>{item.surface === "core" ? "CORE" : "Reels"}</td><td>{item.total}</td></tr>)}</tbody></table></div>
        </>}
      </section>}

      {section === "review" && isAdmin && <section className="content-panel"><div className="panel-heading"><div><span className="eyebrow">OWNER REVIEW</span><h2>الحملات المنتظرة</h2></div></div>
        <div className="table-wrap"><table><thead><tr><th>الحملة</th><th>الهدف</th><th>المواد الإبداعية</th><th>الميزانية</th><th>الإجراء</th></tr></thead><tbody>{reviewQueue.map(item => <tr key={item.id}><td>{item.name}<small className="table-subtitle">{date(item.created_at)} · المعلن {item.owner_id}</small></td><td>{item.objective}</td><td><b>{item.creative_count}</b>{item.creatives.map(creative=>{const destinationUrl=safeHttpUrl(creative.destination_url);return <div className="table-subtitle" key={creative.id}>{creative.title} · {creative.asset_id}<CreativeMediaPreview assetId={creative.asset_id} mediaType={creative.media_type}/> · {destinationUrl?<a href={destinationUrl} target="_blank" rel="noopener noreferrer">الوجهة</a>:"رابط غير صالح"}</div>;})}</td><td>{money(item.budget_minor)}</td><td><div className="action-row"><button type="button" disabled={busy||item.creative_count<1||item.creatives.length!==item.creative_count} onClick={() => onReviewCampaign(item.id,"approve")}>موافقة</button><button type="button" disabled={busy} onClick={() => onReviewCampaign(item.id,"reject")}>رفض</button></div></td></tr>)}{reviewQueue.length === 0 && <tr><td colSpan={5}>لا توجد حملات تنتظر المراجعة.</td></tr>}</tbody></table></div>
      </section>}

      {section === "settings" && <section className="content-panel"><div className="panel-heading"><div><span className="eyebrow">ACCOUNT</span><h2>بيانات الحساب والصلاحيات</h2></div></div><dl className="account-details"><dt>الاسم</dt><dd>{session.user.displayName || "—"}</dd><dt>الهاتف (اختياري)</dt><dd>{session.user.phone || "غير مضاف"}</dd><dt>معرّف الحساب</dt><dd>{session.user.id}</dd><dt>الأدوار</dt><dd>{session.user.roles.join(" · ") || "—"}</dd><dt>حالة الاتصال بالخادم</dt><dd>{apiReady === true ? "متصل" : "غير متصل"}</dd></dl><p className="muted-copy">إدارة الصلاحيات والتحقق من هوية المالك تتم من الخادم، ولا يمكن تغييرها من هذه الشاشة.</p></section>}
    </>
  );
}
