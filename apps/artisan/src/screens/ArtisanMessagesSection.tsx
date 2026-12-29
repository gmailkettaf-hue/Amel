import type { ArtisanDashboardState } from "../useArtisanDashboard";

type Props = { dashboard: ArtisanDashboardState };

export default function ArtisanMessagesSection({ dashboard }: Props) {
  const { conversations, activeConversation, messages, session, messageBody, setMessageBody, messageDraftVersionRef, busy, sendMessage, openConversation, go, load, vc } = dashboard;
  return (
    <section id="messages" className={"panel"+vc("messages")}><div className="section-head"><h2>الرسائل الخاصة والمحادثات ({conversations.length})</h2><button type="button" className="ghost" onClick={()=>void load()}>تحديث</button></div><div className="conversation-list">{conversations.map(c=><button type="button" className={activeConversation===c.id?"conversation-item active":"conversation-item"} key={c.id} onClick={()=>void openConversation(c.id)}>{c.request_id?`طلب #${c.request_id.slice(-8)}`:"محادثة مباشرة"}</button>)}</div>{activeConversation&&<div className="chat-panel"><div className="chat-messages">{messages.map(m=><article className={m.sender_id===session?.user.id?"chat-message mine":"chat-message"} key={m.id}><p>{m.body}</p><small>{new Date(m.created_at).toLocaleString("ar-DZ")}</small></article>)}</div><form className="chat-compose" onSubmit={sendMessage}><input aria-label="رسالتك" maxLength={4000} value={messageBody} onChange={e=>{messageDraftVersionRef.current+=1;setMessageBody(e.target.value);}} placeholder="اكتب رسالتك…"/><button type="submit" className="primary" disabled={busy||!messageBody.trim()}>إرسال</button></form></div>}{!conversations.length&&<p className="muted">لا توجد محادثات بعد. يمكن للزبون بدء المحادثة بعد قبول العرض.</p>}</section>
  );
}
