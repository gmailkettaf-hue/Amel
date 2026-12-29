import { api, SupportCenter } from "@amal/ui";
import AdminNotificationsScreen from "./AdminNotificationsScreen";
import AdminUsersScreen from "./AdminUsersScreen";
import type { AdminDashboardState } from "../useAdminDashboard";
import { AdminMetricsSection, AdminAuditSection, AdminCatalogSection, AdminOutboxSection } from "./AdminPlatformSections";
import { AdminPendingReelsSection, AdminPortfolioModerationSection, AdminReelReportsSection, AdminReelAuditSection, AdminArtisanReviewSection, AdminModerationSection } from "./AdminModerationSections";
import { AdminAdvertisingSection } from "./AdminAdvertisingSection";

type AdminDashboardViewProps = {
  dashboard: AdminDashboardState;
  coreAppUrl: string;
};

/** Renders the admin dashboard without owning its state or server actions. */
export default function AdminDashboardView({ dashboard, coreAppUrl }: AdminDashboardViewProps) {
  const {
    view,
    notifications,
    artisanReviewQueue,
    artisanReviewReason,
    session,
    cases,
    pendingReels,
    reelReports,
    portfolioComments,
    publicationAudit,
    pendingCampaigns,
    managedCampaigns,
    users,
    deadLetters,
    outboxSummary,
    catalogCategories,
    catalogItems,
    auditLog,
    metrics,
    newArtisanName,
    newArtisanBio,
    newArtisanCommune,
    newArtisanAddress,
    newArtisanYears,
    newArtisanCategory,
    newArtisanService,
    newArtisanDescription,
    categoryNameAr,
    categoryNameFr,
    categorySlug,
    itemCategoryId,
    itemNameAr,
    itemNameFr,
    itemSlug,
    filter,
    query,
    error,
    partialErrors,
    busy,
    notice,
    setArtisanReviewReason,
    setNewArtisanName,
    setNewArtisanBio,
    setNewArtisanCommune,
    setNewArtisanAddress,
    setNewArtisanYears,
    setNewArtisanCategory,
    setNewArtisanService,
    setNewArtisanDescription,
    setCategoryNameAr,
    setCategoryNameFr,
    setCategorySlug,
    setItemCategoryId,
    setItemNameAr,
    setItemNameFr,
    setItemSlug,
    setFilter,
    setQuery,
    loadRequestRef,
    load,
    signOut,
    markNotificationRead,
    createAdminArtisan,
    deleteAdminArtisan,
    reviewArtisan,
    reviewReel,
    reviewReelReport,
    reviewPortfolioComment,
    reviewCampaign,
    createAdminCampaign,
    updateCampaignSchedule,
    setCampaignActivation,
    deleteCampaign,
    setUserStatus,
    setUserRoles,
    replayDeadLetter,
    createCategory,
    toggleCatalogCategory,
    toggleCatalogItem,
    createCatalogItem,
    decide,
    go,
    vc,
    visible,
    pendingCount,
    reviewingCount,
    resolvedCount
  } = dashboard;

  if(!session)return <main className="amal dashboard" dir="rtl"><header className="topbar"><a className="brand" href={coreAppUrl}>أمال<span>.</span></a><span>بوابة الإدارة</span></header><section className="auth-wrap"><div className="panel auth-panel"><span className="eyebrow">بوابة الدخول الموحدة</span><h1>دخول المشرفين.</h1><p>سجّل الدخول من أمال Core. صلاحيات الإدارة تُمنح حصراً من الخادم للحسابات المعتمدة.</p><a className="primary" href={`${coreAppUrl}?returnTo=${encodeURIComponent(window.location.href)}`}>المتابعة إلى تسجيل الدخول</a>{error&&<p className="error" role="alert">{error}</p>}</div></section></main>;
return <main className="amal dashboard" dir="rtl"><header className="topbar"><a className="brand" href="/">أمال<span>.</span></a><nav className="dashboard-nav"><a href="#notifications" onClick={e=>{e.preventDefault();go("ops");}}>الإشعارات</a><a href="#reels" onClick={e=>{e.preventDefault();go("moderation");}}>مراجعة Reels</a><a href="#artisan-review" onClick={e=>{e.preventDefault();go("moderation");}}>ملفات الحرفيين</a><a href="#reel-reports" onClick={e=>{e.preventDefault();go("moderation");}}>بلاغات Reels</a><a href="#portfolio-moderation" onClick={e=>{e.preventDefault();go("moderation");}}>تعليقات المعرض</a><a href="#advertising" onClick={e=>{e.preventDefault();go("catalog");}}>مراجعة الإعلانات</a><a href="#outbox" onClick={e=>{e.preventDefault();go("ops");}}>الأحداث الفاشلة</a><a href="#catalog" onClick={e=>{e.preventDefault();go("catalog");}}>الكتالوج</a><a href="#metrics" onClick={e=>{e.preventDefault();go("overview");}}>مؤشرات المنصة</a><a href="#audit" onClick={e=>{e.preventDefault();go("ops");}}>سجل الإدارة</a><a href="#support" onClick={e=>{e.preventDefault();go("people");}}>الدعم</a>{session.user.roles.includes("super_admin")&&<a href="#users" onClick={e=>{e.preventDefault();go("people");}}>الحسابات</a>}<a href="#moderation" onClick={e=>{e.preventDefault();go("moderation");}}>البلاغات</a></nav><div><button type="button" className="ghost" onClick={()=>void load()}>تحديث</button> <button type="button" className="ghost" onClick={()=>void signOut()}>خروج</button></div></header><nav className="admin-mobile-nav" aria-label="التنقل الإداري"><a href="#metrics" onClick={e=>{e.preventDefault();go("overview");}}><span aria-hidden="true">▦</span><small>المؤشرات</small></a><a href="#reels" onClick={e=>{e.preventDefault();go("moderation");}}><span aria-hidden="true">▶</span><small>Reels</small></a><a href="#artisan-review" onClick={e=>{e.preventDefault();go("moderation");}}><span aria-hidden="true">♙</span><small>الحرفيون</small></a><a href="#advertising" onClick={e=>{e.preventDefault();go("catalog");}}><span aria-hidden="true">◈</span><small>الإعلانات</small></a><a href="#moderation" onClick={e=>{e.preventDefault();go("moderation");}}><span aria-hidden="true">⚑</span><small>البلاغات</small></a></nav><section className={"dash-hero"+vc("overview")}><span className="eyebrow">إدارة المنصة</span><h1>مركز المتابعة والإشراف.</h1><p>مراجعة البلاغات وتسجيل قرارات الإشراف.</p><div className="admin-stats"><div><strong>{pendingCount}</strong><span>بلاغات جديدة</span></div><div><strong>{reviewingCount}</strong><span>قيد المراجعة</span></div><div><strong>{resolvedCount}</strong><span>تم حلها</span></div></div></section>{error&&<p className="error" role="alert">{error}</p>}{partialErrors.length>0&&<p className="error" role="alert">تعذر تحميل بعض أقسام الإدارة: {partialErrors.join("، ")}. أعد تحديث البيانات.</p>}{notice&&<p className="notice" role="status">{notice}</p>}{metrics&&<AdminMetricsSection dashboard={dashboard} />}<section id="reels" className={"panel"+vc("moderation")}><div className="section-head"><div><h2>مراجعة مقاطع Reels</h2><p className="muted">لا يظهر المقطع للجمهور قبل اعتماده.</p></div><strong className="count">{pendingReels.length}</strong></div><div className="notification-list">{pendingReels.map(reel=><article className="notification-item" key={reel.id}><div><b>{reel.caption||"مقطع دون وصف"}</b><p>الناشر: {reel.publisher_type} · {reel.publisher_id}</p><small>المقطع: {reel.id} · {new Date(reel.created_at).toLocaleString("ar-DZ")}</small></div><div><button type="button" className="primary" disabled={busy} onClick={()=>void reviewReel(reel.id,"approve")}>اعتماد ونشر</button> <button type="button" className="danger" disabled={busy} onClick={()=>void reviewReel(reel.id,"reject")}>رفض</button></div></article>)}</div>{!pendingReels.length&&<p className="muted">لا توجد مقاطع بانتظار المراجعة.</p>}</section><section id="audit" className={"panel"+vc("ops")}><div className="section-head"><div><h2>سجل إجراءات الإدارة</h2><p className="muted">سجل تغييرات الحسابات والكتالوج والمراجعة وإعادة أحداث Outbox.</p></div><str<AdminPendingReelsSection dashboard={dashboard} />(e.target.value)}/></label><label>الاسم بالفرنسية<input required minLength={2} maxLength={100} value={categoryNameFr} onChange={e=>setCategoryNameFr(e.target.value)}/></label><label>الرابط المختصر (slug)<input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={categorySlug} onChange={e=>setCategorySlug(e.target.value)}/></label><button type="submit" className="primary" disabled={busy}>إضافة التصنيف</button></form><div className="notification-list">{catalogCategories.map(category=><article className="notification-item" key={category.id}><div><b>{category.nameAr} · {category.nameFr}</b><small>{category.slug} · {category.id} · {category.isActive?"نشط":"متوقف"}</small></div><button type="button" className={category.isActive?"danger":"primary"} disabled={busy} onClick={()=>void toggleCatalogCategory(category)}>{category.isActive?"إيقاف":"تفعيل"}</button></ar<AdminAuditSection dashboard={dashboard} />(slug)<input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={itemSlug} onChange={e=>setItemSlug(e.target.value)}/></label><button type="submit" className="primary" disabled={busy||!itemCategoryId}>إضافة الخدمة</button></form><div className="notification-list">{catalogItems.map(item=><article className="notification-item" key={item.id}><div><b>{item.nameAr} · {item.nameFr}</b><small>{item.slug} · {item.id} · {item.isActive?"نشط":"متوقف"}</small></div><button type="button" className={item.isActive?"danger":"primary"} disabled={busy} onClick={()=>void toggleCatalogItem(item)}>{item.isActive?"إيقاف":"تفعيل"}</button></article>)}</div><AdminCatalogSection dashboard={dashboard} />مفعّل حالياً؛ حقل الوسيط يقبل معرّف أصل موجود فقط.</p><button type="submit" className="primary" disabled={busy}>إنشاء الإعلان</button></form><h3>طلبات المعلنين بانتظار المراجعة</h3><div className="notification-list">{pendingCampaigns.map(campaign=><article className="notification-item" key={campaign.id}><div><b>{campaign.name}</b><p>الهدف: {campaign.objective} · الميزانية: {(campaign.budget_minor/100).toLocaleString("ar-DZ")} دج · المواد: {campaign.creative_count}</p><small>صاحب الطلب: {campaign.owner_id} · {new Date(campaign.created_at).toLocaleString("ar-DZ")}</small>{campaign.creatives.map(creative=><p key={creative.id}><b>{creative.title}</b> · الأصل: {creative.asset_id} · <a href={creative.destination_url} target="_blank" rel="noopener noreferrer">فتح الوجهة</a></p>)}</div><div><button type="button" className="primary" disabled={busy||campaign.creative_count<1||campaign.creatives.length!==campaign.creative_count} onClick={()=>void reviewCampaign(campaign.id,"approve")}>موافقة</button> <button type="button" className="danger" disabled={busy} onClick={()=>void reviewCampaign(campaign.id,"reject")}>رفض</button></div></article>)}</div>{!pendingCampaigns.length&&<p className="muted">لا توجد طلبات إعلانية جديدة.</p>}<h3>الإعلانات وإدارة النشر</h3><div className="notification-list">{managedCampaigns.map(campaign=><article className="notification-item" key={campaign.id}><div><b>{campaign.name}</b><p>الحالة: {campaign.status} · {campaign.activated_at?"مفعّل":"غير مفعّل"} · الفترة: {new Date(campaign.starts_at).toLocaleString("ar-DZ")} – {new Date(campaign.ends_at).toLocaleString("ar-DZ")}</p><small>المالك: {campaign.owner_id} · {campaign.id}</small>{campaign.creatives.map(creative=><p key={creative.id}>{creative.title} · {creative.asset_id} · <a href={creative.destination_url} target="_blank" rel="noopener noreferrer">الوجهة</a></p>)}</div><div className="case-actions"><form onSubmit={e=>void updateCampaignSchedule(e,campaign.id)}><label>بداية<input name="startsAt" type="datetime-local" defaultValue={new Date(campaign.starts_at-new Date(campaign.starts_at).getTimezoneOffset()*60000).toISOString().slice(0,16)} required/></label><label>نهاية<input name="endsAt" type="datetime-local" defaultValue={new Date(campaign.ends_at-new Date(campaign.ends_at).getTimezoneOffset()*60000).toISOString().slice(0,16)} required/></label><button type="submit" className="ghost" disabled={busy||!(campaign.status==="approved"||campaign.status==="paused")}>حفظ الجدولة</button></form>{campaign.status==="approved"&&campaign.activated_at?<button type="button" className="danger" di<AdminOutboxSection dashboard={dashboard} />tring("ar-DZ")}</small></div><div className="case-actions">{comment.status==="visible"&&<button type="button" className="ghost" disabled={busy} onClick={()=>void reviewPortfolioComment(comment.id,"hide")}>إخفاء</button>}{comment.status==="hidden"&&<button type="button" className="primary" disabled={busy} onClick={()=>void reviewPortfolioComment(comment.id,"restore")}>استعادة</button>}<button type="button" className="danger" disabled={busy} onClick={()=>void reviewPortfolioComment(comment.id,"delete")}>حذف مخالف</button></div></article>)}</div>{!portfolioComments.length&&<p className="muted">لا توجد تعليقات ظاهرة أو مخفية بانتظار الإشراف.</p>}</section><section id="reel-reports" className={"panel"+vc("moderation")}><div className="section-head"><div><h2>بلاغات Reels</h2><p className="muted">مراجعة بلاغات المقاطع واتخاذ إجراء موثق.</p></div><strong className="count">{reelReports.length}</strong></div><div className="notification-list">{reelReports.map(report=><article className="notification-item" key={report.id}><div><b>{report.reason} · {report.caption||"مقطع دون وصف"}</b><p>المقطع: {report.reel_id} · المبلّغ: {report.reporter_id}</p>{report.details&&<p>{report.details}</p>}<small>الناشر: {report.publisher_type} · {report.publisher_id} · {report.status}</small></div><div className="case-actions">{report.status==="pending"&&<button type="<AdminAdvertisingSection dashboard={dashboard} />Name={"panel"+vc("moderation")}><div className="section-head"><div><h2>قائمة البلاغات</h2><p className="muted">كل إجراء يُسجل في سجل الإدارة.</p></div><strong className="count">{visible.length}</strong></div><label className="filter-field">بحث في البلاغات<input aria-label="بحث في البلاغات" value={query} onChange={e=>setQuery(e.target.value)} placeholder="السبب أو المعرّف أو نوع البلاغ"/></label><div className="tabs"><button type="button" className={filter==="open"?"active":""} onClick={()=>setFilter("open")}>المفتوحة</button><button type="button" className={filter==="resolved"?"active":""} onClick={()=>setFilter("resolved")}>المحلولة</button><button type="button" className={filter==="dismissed"?"active":""} onClick={()=>setFilter("dismissed")}>المرفوضة</button><button type="button" className={filter==="all"?"active":""} onClick={()=>setFilter("all")}>الكل</button></div>{busy&&<p role="status">جارٍ التحميل…</p>}{visible.map(c=><article className="case-row" key={c.id}><div className="case-main"><b>{c.target_type} · {c.target_id}</b><p>{c.reason}</p><small>المبلّغ: {c.reporter_id} · {new Date(c.created_at).toLocaleString("ar-DZ")}</small></div><div className="case-actions"><span className="status">{c.status}</span>{c.status!=="resolved"&&<button type="button" className="ghost" disabled={busy} onClick={()=>void decide(c.id,"resolved")}>حلّ البلاغ</button>}{c.status!=="dismissed"&&<button type="button" className="danger" disabled={busy} onClick={()=>void decide(c.id,"dismissed")}>رفض</button>}{c.status==="pending"&&<button type="button" className="ghost" disabled={busy} onClick={()=>void decide(c.id,"reviewing")}>بدء المراجعة</button>}</div></article>)}{!busy&&!visible.length&&<div className="empty"><b>لا توجد بلاغات في هذا التصنيف</b></div>}</section><SupportCenter request={api} admin /></main>
}
<AdminPortfolioModerationSection dashboard={dashboard} /><AdminReelReportsSection dashboard={dashboard} /><AdminReelAuditSection dashboard={dashboard} /><AdminArtisanReviewSection dashboard={dashboard} /><AdminModerationSection dashboard={dashboard} />