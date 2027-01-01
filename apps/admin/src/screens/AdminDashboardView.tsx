import { api, SupportCenter } from "@amal/ui";
import AdminNotificationsScreen from "./AdminNotificationsScreen";
import AdminUsersScreen from "./AdminUsersScreen";
import type { AdminDashboardState } from "../useAdminDashboard";
import { AdminMetricsSection, AdminAuditSection, AdminCatalogSection, AdminOutboxSection } from "./AdminPlatformSections";
import { AdminPendingReelsSection, AdminReelDistributionSection, AdminPortfolioModerationSection, AdminReelReportsSection, AdminReelAuditSection } from "./AdminReelModerationSections";
import { AdminArtisanReviewSection } from "./AdminArtisanReviewSection";
import { AdminModerationSection } from "./AdminModerationSection";
import { AdminAdvertisingSection } from "./AdminAdvertisingSection";

type AdminDashboardViewProps = {
  dashboard: AdminDashboardState;
  coreAppUrl: string;
};

/** Renders the admin dashboard without owning its state or server actions. */
export default function AdminDashboardView({ dashboard, coreAppUrl }: AdminDashboardViewProps) {
  const {
    notifications,
    session,
    users,
    metrics,
    error,
    partialErrors,
    busy,
    notice,
    load,
    signOut,
    markNotificationRead,
    setUserStatus,
    setUserRoles,
    go,
    vc,
    pendingCount,
    reviewingCount,
    resolvedCount
  } = dashboard;

  if(!session)return <main className="amal dashboard" dir="rtl"><header className="topbar"><a className="brand" href={coreAppUrl}>أمال<span>.</span></a><span>بوابة الإدارة</span></header><section className="auth-wrap"><div className="panel auth-panel"><span className="eyebrow">بوابة الدخول الموحدة</span><h1>دخول المشرفين.</h1><p>سجّل الدخول من أمال Core. صلاحيات الإدارة تُمنح حصراً من الخادم للحسابات المعتمدة.</p><a className="primary" href={`${coreAppUrl}?returnTo=${encodeURIComponent(window.location.href)}`}>المتابعة إلى تسجيل الدخول</a>{error&&<p className="error" role="alert">{error}</p>}</div></section></main>;
return <main className="amal dashboard" dir="rtl"><header className="topbar"><a className="brand" href="/">أمال<span>.</span></a><nav className="dashboard-nav"><a href="#notifications" onClick={e=>{e.preventDefault();go("ops");}}>الإشعارات</a><a href="#reels" onClick={e=>{e.preventDefault();go("moderation");}}>مراجعة Reels</a><a href="#reel-distribution" onClick={e=>{e.preventDefault();go("moderation");}}>توزيع المقاطع</a><a href="#artisan-review" onClick={e=>{e.preventDefault();go("moderation");}}>ملفات الحرفيين</a><a href="#reel-reports" onClick={e=>{e.preventDefault();go("moderation");}}>بلاغات Reels</a><a href="#portfolio-moderation" onClick={e=>{e.preventDefault();go("moderation");}}>تعليقات المعرض</a><a href="#advertising" onClick={e=>{e.preventDefault();go("catalog");}}>مراجعة الإعلانات</a><a href="#outbox" onClick={e=>{e.preventDefault();go("ops");}}>الأحداث الفاشلة</a><a href="#catalog" onClick={e=>{e.preventDefault();go("catalog");}}>الكتالوج</a><a href="#metrics" onClick={e=>{e.preventDefault();go("overview");}}>مؤشرات المنصة</a><a href="#audit" onClick={e=>{e.preventDefault();go("ops");}}>سجل الإدارة</a><a href="#support" onClick={e=>{e.preventDefault();go("people");}}>الدعم</a>{session.user.roles.includes("super_admin")&&<a href="#users" onClick={e=>{e.preventDefault();go("people");}}>الحسابات</a>}<a href="#moderation" onClick={e=>{e.preventDefault();go("moderation");}}>البلاغات</a></nav><div><button type="button" className="ghost" onClick={()=>void load()}>تحديث</button> <button type="button" className="ghost" onClick={()=>void signOut()}>خروج</button></div></header><nav className="admin-mobile-nav" aria-label="التنقل الإداري"><a href="#metrics" onClick={e=>{e.preventDefault();go("overview");}}><span aria-hidden="true">▦</span><small>المؤشرات</small></a><a href="#reels" onClick={e=>{e.preventDefault();go("moderation");}}><span aria-hidden="true">▶</span><small>Reels</small></a><a href="#artisan-review" onClick={e=>{e.preventDefault();go("moderation");}}><span aria-hidden="true">♙</span><small>الحرفيون</small></a><a href="#advertising" onClick={e=>{e.preventDefault();go("catalog");}}><span aria-hidden="true">◈</span><small>الإعلانات</small></a><a href="#moderation" onClick={e=>{e.preventDefault();go("moderation");}}><span aria-hidden="true">⚑</span><small>البلاغات</small></a></nav><section className={"dash-hero"+vc("overview")}><span className="eyebrow">إدارة المنصة</span><h1>مركز المتابعة والإشراف.</h1><p>مراجعة البلاغات وتسجيل قرارات الإشراف.</p><div className="admin-stats"><div><strong>{pendingCount}</strong><span>بلاغات جديدة</span></div><div><strong>{reviewingCount}</strong><span>قيد المراجعة</span></div><div><strong>{resolvedCount}</strong><span>تم حلها</span></div></div></section>{error&&<p className="error" role="alert">{error}</p>}{partialErrors.length>0&&<p className="error" role="alert">تعذر تحميل بعض أقسام الإدارة: {partialErrors.join("، ")}. أعد تحديث البيانات.</p>}{notice&&<p className="notice" role="status">{notice}</p>}{metrics&&<AdminMetricsSection dashboard={dashboard} />}<AdminPendingReelsSection dashboard={dashboard} /><AdminReelDistributionSection dashboard={dashboard} /><AdminAuditSection dashboard={dashboard} /><AdminCatalogSection dashboard={dashboard} /><AdminOutboxSection dashboard={dashboard} /><AdminUsersScreen className={"panel"+vc("people")} users={users} busy={busy} isSuperAdmin={session.user.roles.includes("super_admin")} onSetUserStatus={(id,status)=>void setUserStatus(id,status)} onSetUserRoles={(id,roles)=>void setUserRoles(id,roles)} /><AdminAdvertisingSection dashboard={dashboard} /><AdminPortfolioModerationSection dashboard={dashboard} /><AdminReelReportsSection dashboard={dashboard} /><AdminReelAuditSection dashboard={dashboard} /><AdminNotificationsScreen className={"panel"+vc("ops")} notifications={notifications} onRefresh={()=>void load()} onMarkRead={id=>void markNotificationRead(id)} /><AdminArtisanReviewSection dashboard={dashboard} /><AdminModerationSection dashboard={dashboard} /><SupportCenter request={api} admin /></main>
}
