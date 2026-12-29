import type { Notification } from "../types";

type Props = {
  className: string;
  notifications: Notification[];
  isSignedIn: boolean;
  onRefresh: () => void;
  onMarkRead: (id: string) => void;
};

export default function CustomerNotificationsScreen({ className, notifications, isSignedIn, onRefresh, onMarkRead }: Props) {
  return <section className={className}>
   <div className="section-head"><div><span className="eyebrow">التنبيهات</span><h2>إشعاراتك ({notifications.filter(n=>!n.read_at).length} غير مقروءة)</h2></div><button type="button" className="ghost" onClick={onRefresh}>تحديث</button></div>
   {!isSignedIn?<p className="muted">سجّل الدخول لعرض إشعاراتك.</p>:<div className="notification-list" aria-live="polite">{notifications.map(n=><article className={n.read_at?"notification-item":"notification-item unread"} key={n.id}><div><b>{n.title}</b><p>{n.body}</p><small>{new Date(n.created_at).toLocaleString("ar-DZ")}</small></div>{!n.read_at&&<button type="button" className="ghost" onClick={()=>onMarkRead(n.id)}>تعليم كمقروء</button>}</article>)}{!notifications.length&&<p className="muted">لا توجد إشعارات حالياً.</p>}</div>}
  </section>

  ;
}
