import { useCallback, useEffect, useState } from "react";
import { restoreSession, type AmalSession  } from "@amal/ui";

const CORE_URL = ((import.meta.env as ImportMetaEnv & { VITE_CORE_APP_URL?: string }).VITE_CORE_APP_URL?.trim()) || (import.meta.env.DEV ? `${window.location.protocol}//${window.location.host}/` : "https://amal-core.pages.dev/");
const API = ((import.meta.env as ImportMetaEnv & { VITE_COMMUNITY_API_BASE_URL?: string }).VITE_COMMUNITY_API_BASE_URL || "https://amal-community-backend.wissal-algeria.workers.dev").replace(/\/+$/,"");
type Post = {id:string;author_id:string;author_name:string;author_roles:string[];kind:string;body:string;media_urls:string[];created_at:number;like_count:number;comment_count:number;liked:boolean};
type Comment = {id:string;reply_to_id:string|null;author_id:string;author_name:string;body:string;created_at:number};
type Notice = {id:string;type:string;post_id:string;comment_id:string|null;message:string;created_at:number;read_at:number|null};
type Report = {id:string;post_id:string;reason:string;post_body:string;author_name:string;created_at:number};
let latestAccessToken:string|null=null;
let sessionRefreshInFlight:Promise<AmalSession|null>|null=null;
function refreshCommunitySession():Promise<AmalSession|null>{
 if(!sessionRefreshInFlight){
  sessionRefreshInFlight=restoreSession().then(refreshed=>{
   if(refreshed?.accessToken)latestAccessToken=refreshed.accessToken;
   return refreshed;
  }).finally(()=>{sessionRefreshInFlight=null;});
 }
 return sessionRefreshInFlight;
}
async function request<T>(path:string, token:string, init:RequestInit={}):Promise<T>{
 const send=(accessToken:string)=>{const headers=new Headers(init.headers);headers.set("Authorization",`Bearer ${accessToken}`);headers.set("Accept","application/json");if(init.body && !(init.body instanceof FormData))headers.set("Content-Type","application/json");return fetch(API+path,{...init,headers});};
 const firstToken=latestAccessToken||token;
 let response=await send(firstToken);
 if(response.status===401){
  try{
   if(latestAccessToken&&latestAccessToken!==firstToken){
    response=await send(latestAccessToken);
   }else{
    const refreshed=await refreshCommunitySession();
    if(refreshed?.accessToken&&refreshed.accessToken!==firstToken)response=await send(refreshed.accessToken);
   }
  }catch{/* Preserve the original API response when refresh is unavailable. */}
 }
 if(!response.ok){let message="تعذر إكمال الطلب";try{const data=await response.json() as {message?:string};message=data.message||message;}catch{message="تعذر إكمال الطلب";}throw new Error(message);}
 if(response.status===204)return undefined as T;return response.json() as Promise<T>;
}
export default function App(){
 const [session,setSession]=useState<AmalSession|null>(null);
 const [loading,setLoading]=useState(true);
 const [posts,setPosts]=useState<Post[]>([]);
 const [body,setBody]=useState("");
 const [kind,setKind]=useState("post");
 const [media,setMedia]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [cursor,setCursor]=useState<string|null>(null);
 const [activeComments,setActiveComments]=useState<string|null>(null);
 const [comments,setComments]=useState<Comment[]>([]);
 const [replyTo,setReplyTo]=useState<Comment|null>(null);
 const [notifications,setNotifications]=useState<Notice[]>([]);
 const [unread,setUnread]=useState(0);
 const [reports,setReports]=useState<Report[]>([]);
 const [commentBody,setCommentBody]=useState("");
 const [reporting,setReporting]=useState<string|null>(null);
 const [reportReason,setReportReason]=useState("محتوى غير مناسب");
 const [filter,setFilter]=useState("all");
 const signIn=()=>{const target=window.location.href;window.location.assign(CORE_URL+"?returnTo="+encodeURIComponent(target));};
 const load=useCallback(async(current:AmalSession,reset=true)=>{
  setError("");
  try{const query=new URLSearchParams({limit:"15",...(reset?{}:cursor?{cursor}:{}) ,...(filter!=="all"?{kind:filter}:{})});
   const result=await request<{items:Post[];nextCursor:string|null}>("/api/v1/community/feed?"+query,current.accessToken);
   setPosts(old=>reset?result.items:[...old,...result.items]);setCursor(result.nextCursor);
  }catch(e){setError(e instanceof Error?e.message:"تعذر تحميل المنشورات");}
 },[cursor,filter]);
 useEffect(()=>{let live=true;restoreSession().then(s=>{if(!live)return;if(!s){signIn();return;}latestAccessToken=s.accessToken;setSession(s);}).catch(()=>{if(live)setError("انتهت الجلسة. أعد تسجيل الدخول من بوابة أمال.");}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;}},[]);
 useEffect(()=>{if(session){void load(session,true);void loadNotifications(session);if(session.user.roles?.some((r:string)=>["admin","super_admin"].includes(r)))void loadReports(session);}},[session,filter]);
 async function loadNotifications(current:AmalSession){try{const r=await request<{items:Notice[];unread:number}>("/api/v1/community/notifications",current.accessToken);setNotifications(r.items);setUnread(r.unread);}catch{/* Notifications must not block the feed. */}}
 async function loadReports(current:AmalSession){try{const r=await request<{items:Report[]}>("/api/v1/community/admin/reports",current.accessToken);setReports(r.items);}catch{/* Non-admin sessions are rejected by the server. */}}
 async function markNotice(n:Notice){if(!session)return;try{await request(`/api/v1/community/notifications/${n.id}/read`,session.accessToken,{method:"PATCH"});setNotifications(items=>items.map(x=>x.id===n.id?{...x,read_at:Date.now()}:x));setUnread(x=>Math.max(0,x-1));}catch(e){setError(e instanceof Error?e.message:"تعذر تحديث الإشعار");}}
 async function readAll(){if(!session)return;try{await request("/api/v1/community/notifications/read-all",session.accessToken,{method:"POST"});setNotifications(items=>items.map(x=>({...x,read_at:Date.now()})));setUnread(0);}catch(e){setError(e instanceof Error?e.message:"تعذر تحديث الإشعارات");}}
 async function moderateReport(id:string,status:"resolved"|"dismissed",postId?:string){if(!session)return;try{if(postId&&status==="resolved")await request(`/api/v1/community/admin/posts/${postId}`,session.accessToken,{method:"PATCH",body:JSON.stringify({status:"hidden"})});await request(`/api/v1/community/admin/reports/${id}`,session.accessToken,{method:"PATCH",body:JSON.stringify({status})});setReports(items=>items.filter(x=>x.id!==id));if(postId&&status==="resolved")setPosts(items=>items.filter(x=>x.id!==postId));}catch(e){setError(e instanceof Error?e.message:"تعذر تنفيذ إجراء الإشراف");}}
 async function publish(e:React.FormEvent){e.preventDefault();if(!session||!body.trim())return;setBusy(true);setError("");try{const urls=media.split("\n").map(x=>x.trim()).filter(Boolean);await request("/api/v1/community/posts",session.accessToken,{method:"POST",body:JSON.stringify({body:body.trim(),kind,mediaUrls:urls})});setBody("");setMedia("");await load(session,true);}catch(e){setError(e instanceof Error?e.message:"تعذر نشر المنشور");}finally{setBusy(false);}}
 async function like(post:Post){if(!session)return;try{const result=await request<{liked:boolean;likeCount:number}>(`/api/v1/community/posts/${post.id}/like`,session.accessToken,{method:"POST"});setPosts(items=>items.map(p=>p.id===post.id?{...p,liked:result.liked,like_count:result.likeCount}:p));}catch(e){setError(e instanceof Error?e.message:"تعذر تسجيل التفاعل");}}
 async function loadComments(postId:string){try{const r=await request<{items:Comment[]}>(`/api/v1/community/posts/${postId}/comments`,session!.accessToken);setComments(r.items);}catch(e){setError(e instanceof Error?e.message:"تعذر تحميل التعليقات");}}
 async function showComments(postId:string){if(activeComments===postId){setActiveComments(null);return;}setActiveComments(postId);await loadComments(postId);}
 async function addComment(e:React.FormEvent){e.preventDefault();if(!session||!activeComments||!commentBody.trim())return;try{await request(`/api/v1/community/posts/${activeComments}/comments`,session.accessToken,{method:"POST",body:JSON.stringify({body:commentBody.trim(),...(replyTo?{replyToId:replyTo.id}:{})})});setCommentBody("");setReplyTo(null);await loadComments(activeComments);await load(session,true);await loadNotifications(session);}catch(e){setError(e instanceof Error?e.message:"تعذر إضافة التعليق");}}
 async function report(e:React.FormEvent){e.preventDefault();if(!session||!reporting)return;try{await request(`/api/v1/community/posts/${reporting}/reports`,session.accessToken,{method:"POST",body:JSON.stringify({reason:reportReason})});setReporting(null);}catch(e){setError(e instanceof Error?e.message:"تعذر إرسال البلاغ");}}
 if(loading)return <main className="loading">جارٍ فتح مجتمع أمال…</main>;
 if(!session)return <main className="loading"><p>يلزم تسجيل الدخول بحساب أمال.</p><button onClick={signIn}>تسجيل الدخول</button></main>;
 return <main className="community" dir="rtl">
  <header className="topbar"><a className="brand" href={CORE_URL}><span className="mark">أ</span><span>أمال</span></a><a href={CORE_URL} className="back">الرئيسية</a><span className="user">{session.user.displayName}</span></header>
  <section className="intro"><div><small>مجتمع أمال</small><h1>الكلمة تجمعنا،<br/><em>والخبرة تفيد الجميع.</em></h1><p>اسأل، شارك تجربتك، اعرض عملك، وتواصل مع الحرفيين والعملاء.</p></div><div className="intro-symbol">أ</div></section>
  <section className="layout"><div className="feed-column">\n   <section className="notice-panel"><div className="notice-heading"><strong>الإشعارات {unread>0&&<span className="notice-count">{unread}</span>}</strong><button type="button" onClick={()=>void readAll()} disabled={!unread}>تحديد الكل كمقروء</button></div>{notifications.length?notifications.slice(0,8).map(n=><button type="button" key={n.id} className={`notice-item ${n.read_at?"read":"unread"}`} onClick={()=>void markNotice(n)}><span>{n.message}</span><small>{new Date(n.created_at).toLocaleString("ar-DZ")}</small></button>):<p className="notice-empty">لا توجد إشعارات بعد.</p>}</section>
   <form className="composer" onSubmit={publish}><div className="composer-title"><span className="avatar">{session.user.displayName.slice(0,1)}</span><strong>شارك منشوراً مع مجتمع أمال</strong></div>
    <select value={kind} onChange={e=>setKind(e.target.value)} aria-label="نوع المنشور"><option value="post">منشور عام</option><option value="question">سؤال</option><option value="service">طلب خدمة</option><option value="advice">طلب نصيحة</option><option value="showcase">عرض عمل</option></select>
    <textarea value={body} onChange={e=>setBody(e.target.value)} maxLength={5000} required placeholder="بماذا تفكر؟ اكتب سؤالك أو شارك عملاً أو تجربة…"/>
    <details className="media-entry"><summary>إضافة صور (روابط صور مستضافة)</summary><textarea value={media} onChange={e=>setMedia(e.target.value)} placeholder="ضع رابط صورة في كل سطر" rows={2}/></details>
    <div className="composer-bottom"><small>{body.length}/5000</small><button disabled={busy||!body.trim()}>{busy?"جارٍ النشر…":"نشر المنشور"}</button></div>
   </form>
   {session.user.roles?.some((r:string)=>["admin","super_admin"].includes(r))&&<section className="moderation-panel"><div className="notice-heading"><strong>مراجعة البلاغات ({reports.length})</strong></div>{reports.length?reports.map(r=><article className="report-item" key={r.id}><b>{r.author_name}</b><p>{r.post_body}</p><small>سبب البلاغ: {r.reason}</small><div><button type="button" onClick={()=>void moderateReport(r.id,"resolved",r.post_id)}>إخفاء المنشور</button><button type="button" className="secondary" onClick={()=>void moderateReport(r.id,"dismissed")}>رفض البلاغ</button></div></article>):<p className="notice-empty">لا توجد بلاغات مفتوحة.</p>}</section>}\n   <div className="feed-tools"><h2>آخر المنشورات</h2><select value={filter} onChange={e=>setFilter(e.target.value)} aria-label="تصفية المنشورات"><option value="all">كل المنشورات</option><option value="question">أسئلة</option><option value="service">طلبات خدمة</option><option value="advice">نصائح</option><option value="showcase">عرض أعمال</option></select></div>
   {error&&<p className="error" role="alert">{error}</p>}
   {posts.map(post=><article className="post" key={post.id}><header><span className="avatar">{post.author_name.slice(0,1)}</span><div><strong>{post.author_name}</strong><small>{post.author_roles.includes("artisan")?"حرفي": "عضو في أمال"} · {new Date(post.created_at).toLocaleString("ar-DZ")}</small></div><span className="kind">{({question:"سؤال",service:"طلب خدمة",advice:"نصيحة",showcase:"عرض عمل",post:"منشور"} as Record<string,string>)[post.kind]||"منشور"}</span></header>
    <p className="post-body">{post.body}</p>{post.media_urls.length>0&&<div className={post.media_urls.length===1?"media-grid single":"media-grid"}>{post.media_urls.map((url,i)=><img key={url+i} src={url} loading="lazy" alt="صورة مرفقة بالمنشور" referrerPolicy="no-referrer"/>)}</div>}
    <div className="counts"><span>{post.like_count} إعجاب</span><span>{post.comment_count} تعليق</span></div><div className="actions"><button aria-pressed={post.liked} onClick={()=>void like(post)}>{post.liked?"♥ أعجبني":"♡ إعجاب"}</button><button onClick={()=>void showComments(post.id)}>تعليق</button><button onClick={()=>navigator.clipboard?.writeText(location.origin+"/community/?post="+post.id)}>مشاركة</button><button className="report" onClick={()=>setReporting(post.id)}>إبلاغ</button></div>
    {activeComments===post.id&&<div className="comments">{comments.map(c=><div key={c.id} className={`comment-row ${c.reply_to_id?"nested":""}`}><p><b>{c.author_name}</b> {c.body}</p><button type="button" className="reply-link" onClick={()=>setReplyTo(c)}>رد</button></div>)}{replyTo&&<div className="replying">الرد على {replyTo.author_name}<button type="button" onClick={()=>setReplyTo(null)}>إلغاء</button></div>}<form onSubmit={addComment}><input value={commentBody} onChange={e=>setCommentBody(e.target.value)} maxLength={1500} placeholder={replyTo?`رد على ${replyTo.author_name}…`:"اكتب تعليقاً…"}/><button disabled={!commentBody.trim()}>إرسال</button></form></div>}</article>)}
   {!posts.length&&!error&&<div className="empty"><h3>لا توجد منشورات بعد</h3><p>ابدأ أول نقاش في مجتمع أمال.</p></div>}
   {cursor&&<button className="more" onClick={()=>void load(session,false)}>عرض المزيد</button>}
  </div><aside><h3>مجتمع الحرفيين والعملاء</h3><p>مساحة لتبادل الخبرة وطرح الأسئلة وطلب المساعدة وعرض الأعمال.</p><div className="side-note"><b>احترام المجتمع</b><span>لا تنشر بيانات شخصية أو محتوى مخالفاً. يمكنك الإبلاغ عن أي منشور غير مناسب.</span></div><a href={CORE_URL}>العودة إلى تطبيقات Amal</a></aside></section>
  {reporting&&<div className="modal"><form onSubmit={report}><h3>الإبلاغ عن المنشور</h3><select value={reportReason} onChange={e=>setReportReason(e.target.value)}><option>محتوى غير مناسب</option><option>إساءة أو مضايقة</option><option>احتيال أو تضليل</option><option>محتوى غير متعلق</option></select><div><button type="button" className="secondary" onClick={()=>setReporting(null)}>إلغاء</button><button>إرسال البلاغ</button></div></form></div>}
 </main>;
}