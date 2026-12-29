import type { CustomerDashboardState } from "../useCustomerDashboard";
import CustomerNotificationsScreen from "./CustomerNotificationsScreen";

type Props = { dashboard: CustomerDashboardState };

export default function CustomerCommunicationSection({ dashboard }: Props) {
  const { session, view, notifications, conversations, hiddenConversations, showHiddenConversations, messages, activeConversation, messageBody, busy, setMessageBody, messageDraftVersionRef, loadNotifications, markNotificationRead, loadConversations, loadHiddenConversations, hideConversation, restoreConversation, toggleHiddenConversationView, openConversation, sendMessage } = dashboard;
  return (
    <>
  <CustomerNotificationsScreen className={"section "+(view==="notifications"?"":"app-view-hidden")} notifications={notifications} isSignedIn={!!session} onRefresh={()=>void loadNotifications()} onMarkRead={id=>void markNotificationRead(id)} /><section className={"section "+(view==="messages"?"":"app-view-hidden")}>
   <div className="section-head"><div><span className="eyebrow">تواصل مباشر</span><h2>محادثاتك مع الحرفيين</h2></div><div><button type="button" className="ghost" onClick={()=>void toggleHiddenConversationView()}>{showHiddenConversations?"عرض المحادثات":"المحادثات المخفية"}</button><button type="button" className="ghost" onClick={()=>void (showHiddenConversations?loadHiddenConversations():loadConversations())}>تحديث</button></div></div>
   {!session?<p className="muted">سجّل الدخول لعرض المحادثات.</p>:<>
    <div className="conversation-list">{(showHiddenConversations?hiddenConversations:conversations).map(c=><div className="conversation-item" key={c.id}><button type="button" className={activeConversation===c.id?"conversation-item active":"conversation-item"} onClick={()=>void openConversation(c.id)}>{c.request_id?`طلب #${c.request_id.slice(-8)}`:`محادثة مع ${c.artisan_name??"الحرفي"}`}</button>{showHiddenConversations?<button type="button" className="ghost" disabled={busy} onClick={()=>void restoreConversation(c.id)}>استعادة</button>:<button type="button" className="ghost" disabled={busy} onClick={()=>void hideConversation(c.id)}>إخفاء</button>}</div>)}</div>
    {activeConversation&&<div className="chat-panel"><div className="chat-messages">{messages.map(m=><article className={m.sender_id===session.user.id?"chat-message mine":"chat-message"} key={m.id}><p>{m.body}</p><small>{new Date(m.created_at).toLocaleString("ar-DZ")}</small></article>)}</div><form className="chat-compose" onSubmit={sendMessage}><input aria-label="رسالتك" maxLength={4000} value={messageBody} onChange={e=>{messageDraftVersionRef.current+=1;setMessageBody(e.target.value);}} placeholder="اكتب رسالتك…"/><button type="submit" className="primary" disabled={busy||!messageBody.trim()}>إرسال</button></form></div>}
   </>}
  </section>
    </>
  );
}
