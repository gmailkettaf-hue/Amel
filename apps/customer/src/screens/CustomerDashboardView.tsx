import { api, SupportCenter } from "@amal/ui";
import type { View } from "../types";
import type { CustomerDashboardState } from "../useCustomerDashboard";
import CustomerHomeSections from "./CustomerHomeSections";
import CustomerExploreSection from "./CustomerExploreSection";
import CustomerRequestSection from "./CustomerRequestSection";
import CustomerCommunicationSection from "./CustomerCommunicationSection";
import CustomerAccountSection from "./CustomerAccountSection";

const tabs: Array<{ view: View; label: string; icon: string }> = [
  { view: "home", label: "الرئيسية", icon: "⌂" },
  { view: "explore", label: "اكتشف", icon: "⌕" },
  { view: "request", label: "طلب خدمة", icon: "＋" },
  { view: "messages", label: "الرسائل", icon: "✉" },
  { view: "account", label: "حسابي", icon: "●" },
];

type CustomerDashboardViewProps = { dashboard: CustomerDashboardState; coreAppUrl: string };

export default function CustomerDashboardView({ dashboard, coreAppUrl }: CustomerDashboardViewProps) {
  const { view, go, unreadNotificationCount, error, notice, session, signOut } = dashboard;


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

  <CustomerHomeSections dashboard={dashboard} coreAppUrl={coreAppUrl} />  <CustomerExploreSection dashboard={dashboard} />  <CustomerRequestSection dashboard={dashboard} />  <CustomerCommunicationSection dashboard={dashboard} />  <CustomerAccountSection dashboard={dashboard} coreAppUrl={coreAppUrl} />  {session&&<SupportCenter request={api} />}

  <nav className="customer-mobile-nav app-bottom-nav" aria-label="التنقل السفلي">{tabs.map(t=><button type="button" key={t.view} className={view===t.view?"active":""} aria-current={view===t.view?"page":undefined} onClick={()=>go(t.view)}><span aria-hidden="true">{t.icon}</span><small>{t.label}</small></button>)}</nav>
  <footer>أمال © 2026 <span>من سطيف، لكل الجزائر.</span></footer>
 </main>;
}
