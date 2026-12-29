import { useEffect,useRef,useState } from "react";
import { api,isStaleSessionRequest,logout,restoreSession,SupportCenter,type AmalSession } from "@amal/ui";

const coreEnvironment = (import.meta as ImportMeta & { env?: { VITE_CORE_APP_URL?: string; DEV?: boolean } }).env ?? {};
const coreAppUrl = coreEnvironment.VITE_CORE_APP_URL?.trim() || (coreEnvironment.DEV ? `${window.location.protocol}//${window.location.host}/` : "https://amal-core.pages.dev/");
type View="home"|"explore"|"request"|"messages"|"notifications"|"account";
const tabs:Array<{view:View;label:string;icon:string}>=[
 {view:"home",label:"الرئيسية",icon:"⌂"},
 {view:"explore",label:"اكتشف",icon:"⌕"},
 {view:"request",label:"طلب خدمة",icon:"＋"},
 {view:"messages",label:"الرسائل",icon:"✉"},
 {view:"account",label:"حسابي",icon:"●"},
];
type Category={id:string;nameAr:string;nameFr:string};
type Artisan={user_id:string;display_name:string;bio:string|null;commune:string;years_experience:number;is_available:number;is_showcase:number;offering_id:string;title:string;description:string|null;price_min:number|null;price_max:number|null};
type RequestRow={id:string;title:string;description:string;commune:string;status:string;created_at:number};
type Quote={id:string;artisan_id:string;artisan_name:string|null;artisan_commune:string|null;amount:number;currency:string;description:string|null;estimated_days:number|null;status:string;created_at:number};
type Service={id:string;request_id:string;status:string;created_at:number;updated_at:number};
type Review={id:string;service_id:string;rating:number;comment:string|null;created_at:number};
type Conversation={id:string;request_id:string|null;customer_id:string;artisan_id:string;artisan_name?:string;last_message_at:number|null};
type Message={id:string;conversation_id:string;sender_id:string;body:string;created_at:number};
type Notification={id:string;type:string;title:string;body:string;read_at:number|null;created_at:number};
type Address={id:string;label:string;commune:string;addressLine:string;latitude:number|null;longitude:number|null;isDefault:boolean};
type CustomerProfile={userId:string;preferredLanguage:"ar"|"fr";bio:string|null};
export default function App(){
 const conversationRequestRef=useRef(0),activeConversationRef=useRef("");const messageDraftVersionRef=useRef(0);const searchRequestRef=useRef(0),requestsLoadRef=useRef(0),profileLoadRef=useRef(0),addressesLoadRef=useRef(0),notificationsLoadRef=useRef(0),conversationsLoadRef=useRef(0),quotesLoadRef=useRef<Record<string,number>>({});
 const [session,setSession]=useState<AmalSession|null>(null);
 const [view,setView]=useState<View>("home");
 const go=(next:View)=>{setView(next);window.scrollTo({top:0,behavior:"smooth"});};
 const categoryPhotoPosition=(name:string,index:number)=>{const n=name.toLowerCase();if(/نجار|نجارة|خشب|منجور/.test(n))return "50% 0%";if(/كهرب|كهرباء/.test(n))return "0% 0%";if(/لحام|حداد|حدادة|معادن/.test(n))return "100% 0%";if(/سباك|سباكة|ماء|صحي/.test(n))return "0% 100%";if(/تبريد|تكييف|تدفئة/.test(n))return "50% 100%";if(/ميكانيك|سيارات|ميكانيكي/.test(n))return "100% 100%";return ["0% 0%","50% 0%","100% 0%","0% 100%","50% 100%","100% 100%"][index%6];};
 const [categories,setCategories]=useState<Category[]>([]),[categoryId,setCategoryId]=useState(""),[items,setItems]=useState<Artisan[]>([]),[requests,setRequests]=useState<RequestRow[]>([]),[quotes,setQuotes]=useState<Record<string,Quote[]>>({}),[services,setServices]=useState<Service[]>([]),[reviews,setReviews]=useState<Review[]>([]),[reviewRatings,setReviewRatings]=useState<Record<string,string>>({}),[reviewComments,setReviewComments]=useState<Record<string,string>>({});
 const [notifications,setNotifications]=useState<Notification[]>([]),[unreadNotificationCount,setUnreadNotificationCount]=useState(0),[addresses,setAddresses]=useState<Address[]>([]),[preferredLanguage,setPreferredLanguage]=useState<"ar"|"fr">("ar"),[customerBio,setCustomerBio]=useState(""),[addressLabel,setAddressLabel]=useState("المنزل"),[addressCommune,setAddressCommune]=useState(""),[addressLine,setAddressLine]=useState("");const [conversations,setConversations]=useState<Conversation[]>([]),[hiddenConversations,setHiddenConversations]=useState<Conversation[]>([]),[showHiddenConversations,setShowHiddenConversations]=useState(false),[favoriteArtisanIds,setFavoriteArtisanIds]=useState<string[]>([]),[messages,setMessages]=useState<Message[]>([]),[activeConversation,setActiveConversation]=useState(""),[messageBody,setMessageBody]=useState("");
 const [query,setQuery]=useState(""),[commune,setCommune]=useState(""),[searchCategoryId,setSearchCategoryId]=useState(""),[directoryCategoryId,setDirectoryCategoryId]=useState(""),[hasSearched,setHasSearched]=useState(false),[requestTitle,setRequestTitle]=useState(""),[requestDescription,setRequestDescription]=useState(""),[requestCommune,setRequestCommune]=useState(""),[requestDraftOwner,setRequestDraftOwner]=useState(""),[busy,setBusy]=useState(false),[requestsLoading,setRequestsLoading]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 useEffect(()=>{
  let active=true;
  void restoreSession().then(async restored=>{
   if(!active||!restored)return;
   if(restored.user.roles.includes("customer")){setSession(restored);void loadRequests();}
   else await logout();
  }).catch(()=>{}).finally(()=>{
   if(!active)return;
   void api<{categories:Category[]}>("/api/v1/catalog/categories")
    .then(result=>{if(active)setCategories(result.categories??[]);})
    .catch(error=>{if(active&&!isStaleSessionRequest(error))setError(error instanceof Error?error.message:"تعذر تحميل التخصصات");});
  });
  return()=>{active=false;};
 },[]);
  useEffect(()=>{
   const userId=session?.user.id;
   if(!userId){setRequestDraftOwner("");return;}
   try{
    const raw=localStorage.getItem(`amal.customer.request-draft.v1:${userId}`);
    const draft=raw?JSON.parse(raw) as {categoryId?:unknown;title?:unknown;description?:unknown;commune?:unknown}:null;
    setCategoryId(typeof draft?.categoryId==="string"?draft.categoryId:"");
    setRequestTitle(typeof draft?.title==="string"?draft.title:"");
    setRequestDescription(typeof draft?.description==="string"?draft.description:"");
    setRequestCommune(typeof draft?.commune==="string"?draft.commune:"");
   }catch{
    setCategoryId("");setRequestTitle("");setRequestDescription("");setRequestCommune("");
   }
   setRequestDraftOwner(userId);
  },[session?.user.id]);
  useEffect(()=>{
   const userId=session?.user.id;
   if(!userId||requestDraftOwner!==userId)return;
   const draft={categoryId,title:requestTitle,description:requestDescription,commune:requestCommune};
   try{
    if(Object.values(draft).some(value=>value.trim()))localStorage.setItem(`amal.customer.request-draft.v1:${userId}`,JSON.stringify(draft));
    else localStorage.removeItem(`amal.customer.request-draft.v1:${userId}`);
   }catch{/* Local draft storage is optional; request submission remains available. */}
  },[session?.user.id,requestDraftOwner,categoryId,requestTitle,requestDescription,requestCommune]);
 async function loadRequests(){const requestId=++requestsLoadRef.current;setRequestsLoading(true);try{const [r,v,w]=await Promise.all([api<{requests:RequestRow[]}>("/api/v1/requests/me"),api<{services:Service[]}>("/api/v1/services/me"),api<{reviews:Review[]}>("/api/v1/reviews/me")]);if(requestId!==requestsLoadRef.current)return;setRequests(r.requests??[]);setServices(v.services??[]);setReviews(w.reviews??[]);void loadConversations();void loadNotifications();void loadAddresses();void loadProfile();void loadFavorites();for(const row of r.requests??[]){void loadQuotes(row.id);}}catch (e) { if (isStaleSessionRequest(e)) return;if(requestId===requestsLoadRef.current)setError(e instanceof Error?e.message:"تعذر تحميل طلباتك");}finally{if(requestId===requestsLoadRef.current)setRequestsLoading(false);}}
 async function loadProfile(){const requestId=++profileLoadRef.current;try{const profile=await api<CustomerProfile>("/api/v1/customers/me");if(requestId!==profileLoadRef.current)return;setPreferredLanguage(profile.preferredLanguage);setCustomerBio(profile.bio??"");}catch (e) { if (isStaleSessionRequest(e)) return;if(requestId===profileLoadRef.current)setError(e instanceof Error?e.message:"تعذر تحميل الملف الشخصي");}}
 async function loadAddresses(){const requestId=++addressesLoadRef.current;try{const r=await api<{addresses:Address[]}>("/api/v1/customers/me/addresses");if(requestId===addressesLoadRef.current)setAddresses(r.addresses??[]);}catch (e) { if (isStaleSessionRequest(e)) return;if(requestId===addressesLoadRef.current)setError(e instanceof Error?e.message:"تعذر تحميل العناوين");}}
 async function loadNotifications(){const requestId=++notificationsLoadRef.current;try{const [r,count]=await Promise.all([api<{notifications:Notification[]}>("/api/v1/notifications"),api<{count:number}>("/api/v1/notifications/unread-count")]);if(requestId===notificationsLoadRef.current){setNotifications(r.notifications??[]);setUnreadNotificationCount(count.count??0);}}catch (e) { if (isStaleSessionRequest(e)) return;if(requestId===notificationsLoadRef.current)setError(e instanceof Error?e.message:"تعذر تحميل الإشعارات");}}
 async function saveCustomerProfile(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");try{await api("/api/v1/customers/me",{method:"PATCH",body:JSON.stringify({preferredLanguage,bio:customerBio.trim()||null})});setNotice("تم حفظ تفضيلات حسابك.");}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر حفظ الملف الشخصي");}finally{setBusy(false);}}
 async function createAddress(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");try{await api("/api/v1/customers/me/addresses",{method:"POST",body:JSON.stringify({label:addressLabel,commune:addressCommune,addressLine,isDefault:addresses.length===0})});setAddressLine("");await loadAddresses();setNotice("تم حفظ العنوان.");}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر حفظ العنوان");}finally{setBusy(false);}}
 async function setDefaultAddress(id:string){setBusy(true);setError("");try{await api(`/api/v1/customers/me/addresses/${id}`,{method:"PATCH",body:JSON.stringify({isDefault:true})});await loadAddresses();}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر تعيين العنوان الافتراضي");}finally{setBusy(false);}}
 async function deleteAddress(id:string){setBusy(true);setError("");try{await api(`/api/v1/customers/me/addresses/${id}`,{method:"DELETE"});await loadAddresses();setNotice("تم حذف العنوان.");}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر حذف العنوان");}finally{setBusy(false);}}
 async function markNotificationRead(id:string){try{await api(`/api/v1/notifications/${id}/read`,{method:"PATCH"});const wasUnread=notifications.some(n=>n.id===id&&!n.read_at);setNotifications(rows=>rows.map(n=>n.id===id?{...n,read_at:Date.now()}:n));if(wasUnread)setUnreadNotificationCount(count=>Math.max(0,count-1));}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر تحديث الإشعار");}}
 async function loadConversations(){const requestId=++conversationsLoadRef.current;try{const r=await api<{conversations:Conversation[]}>("/api/v1/conversations");if(requestId===conversationsLoadRef.current)setConversations(r.conversations??[]);}catch (e) { if (isStaleSessionRequest(e)) return;if(requestId===conversationsLoadRef.current)setError(e instanceof Error?e.message:"تعذر تحميل المحادثات");}}
 async function loadFavorites(){try{const r=await api<{favorites:Array<{artisan_id:string}>}>("/api/v1/customers/me/favorites");setFavoriteArtisanIds((r.favorites??[]).map(x=>x.artisan_id));}catch(e){if(!isStaleSessionRequest(e))setError(e instanceof Error?e.message:"تعذر تحميل المفضّلة");}}
 async function toggleFavorite(artisanId:string){setBusy(true);setError("");try{const method=favoriteArtisanIds.includes(artisanId)?"DELETE":"POST";await api("/api/v1/customers/me/favorites/"+artisanId,{method,body:method==="POST"?"{}":undefined});await loadFavorites();}catch(e){if(!isStaleSessionRequest(e))setError(e instanceof Error?e.message:"تعذر تحديث المفضّلة");}finally{setBusy(false);}}
 async function loadHiddenConversations(){try{const r=await api<{conversations:Conversation[]}>("/api/v1/conversations/hidden");setHiddenConversations(r.conversations??[]);}catch(e){if(!isStaleSessionRequest(e))setError(e instanceof Error?e.message:"تعذر تحميل المحادثات المخفية");}}
 async function hideConversation(id:string){setBusy(true);setError("");try{await api("/api/v1/conversations/"+id+"/hide",{method:"POST",body:"{}"});if(activeConversationRef.current===id){activeConversationRef.current="";setActiveConversation("");setMessages([]);}await loadConversations();}catch(e){if(!isStaleSessionRequest(e))setError(e instanceof Error?e.message:"تعذر إخفاء المحادثة");}finally{setBusy(false);}} async function restoreConversation(id:string){setBusy(true);setError("");try{await api("/api/v1/conversations/"+id+"/hide",{method:"DELETE"});await loadHiddenConversations();await loadConversations();}catch(e){if(!isStaleSessionRequest(e))setError(e instanceof Error?e.message:"تعذر استعادة المحادثة");}finally{setBusy(false);}}
 async function toggleHiddenConversationView(){if(!showHiddenConversations)await loadHiddenConversations();setShowHiddenConversations(value=>!value);}

 async function startConversation(requestId:string){setBusy(true);setError("");try{const r=await api<{id:string}>("/api/v1/conversations",{method:"POST",body:JSON.stringify({requestId})});await loadConversations();await openConversation(r.id);setView("messages");}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر فتح المحادثة");}finally{setBusy(false);}}
 async function openConversation(id:string){const requestId=++conversationRequestRef.current;if(activeConversationRef.current!==id){messageDraftVersionRef.current+=1;setMessageBody("");}activeConversationRef.current=id;setActiveConversation(id);setMessages([]);try{const r=await api<{messages:Message[]}>(`/api/v1/conversations/${id}/messages`);if(requestId===conversationRequestRef.current&&activeConversationRef.current===id)setMessages(r.messages??[]);}catch (e) { if (isStaleSessionRequest(e)) return;if(requestId===conversationRequestRef.current)setError(e instanceof Error?e.message:"تعذر تحميل الرسائل");}}
 async function sendMessage(e:React.FormEvent){e.preventDefault();const targetConversationId=activeConversationRef.current;const messageToSend=messageBody.trim();const draftVersion=messageDraftVersionRef.current;if(!targetConversationId||!messageToSend)return;setBusy(true);setError("");try{await api(`/api/v1/conversations/${targetConversationId}/messages`,{method:"POST",body:JSON.stringify({body:messageToSend})});if(activeConversationRef.current===targetConversationId){if(messageDraftVersionRef.current===draftVersion){messageDraftVersionRef.current+=1;setMessageBody("");}await openConversation(targetConversationId);}await loadConversations();}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر إرسال الرسالة");}finally{setBusy(false);}}
 async function loadQuotes(id:string){const requestId=(quotesLoadRef.current[id]??0)+1;quotesLoadRef.current[id]=requestId;try{const r=await api<{quotes:Quote[]}>(`/api/v1/quotes/request/${id}`);if(quotesLoadRef.current[id]===requestId)setQuotes(v=>({...v,[id]:r.quotes??[]}));}catch (e) { if (isStaleSessionRequest(e)) return;if(quotesLoadRef.current[id]===requestId)setError(e instanceof Error?e.message:"تعذر تحميل العروض");}}
 async function completeService(id:string){setBusy(true);setError("");try{await api(`/api/v1/services/${id}/status`,{method:"PATCH",body:JSON.stringify({status:"completed"})});setNotice("تم تأكيد إتمام الخدمة.");await loadRequests();}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر إتمام الخدمة");}finally{setBusy(false);}}
 async function submitReview(e:React.FormEvent,id:string){e.preventDefault();setBusy(true);setError("");try{await api("/api/v1/reviews",{method:"POST",body:JSON.stringify({serviceId:id,rating:Number(reviewRatings[id]),comment:reviewComments[id]||undefined})});setNotice("شكراً لك، تم إرسال تقييمك.");await loadRequests();}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر إرسال التقييم");}finally{setBusy(false);}}
 async function decide(id:string,decision:"accepted"|"rejected"){setBusy(true);setError("");try{await api(`/api/v1/quotes/${id}/decision`,{method:"PATCH",body:JSON.stringify({decision})});setNotice(decision==="accepted"?"تم قبول العرض وإنشاء طلب الخدمة.":"تم رفض العرض.");await loadRequests();}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر اتخاذ القرار");}finally{setBusy(false);}}
 async function search(e?:React.FormEvent){e?.preventDefault();const requestId=++searchRequestRef.current;setBusy(true);setError("");try{const p=new URLSearchParams();if(query.trim().length>=2)p.set("q",query.trim());if(commune.trim())p.set("commune",commune.trim());if(searchCategoryId)p.set("categoryId",searchCategoryId);p.set("limit","30");const r=await api<{artisans:Artisan[]}>(`/api/v1/artisans?${p}`);if(requestId===searchRequestRef.current){setItems(r.artisans);setHasSearched(true);}}catch (x) { if (isStaleSessionRequest(x)) return;if(requestId===searchRequestRef.current)setError(x instanceof Error?x.message:"تعذر البحث");}finally{if(requestId===searchRequestRef.current)setBusy(false);}}
 async function searchByCategory(id:string){setSearchCategoryId(id);const requestId=++searchRequestRef.current;setBusy(true);setError("");try{const p=new URLSearchParams();if(query.trim().length>=2)p.set("q",query.trim());if(commune.trim())p.set("commune",commune.trim());if(id)p.set("categoryId",id);p.set("limit","30");const r=await api<{artisans:Artisan[]}>(`/api/v1/artisans?${p}`);if(requestId===searchRequestRef.current){setItems(r.artisans);setHasSearched(true);}}catch (x) { if (isStaleSessionRequest(x)) return;if(requestId===searchRequestRef.current)setError(x instanceof Error?x.message:"تعذر تحميل التخصص");}finally{if(requestId===searchRequestRef.current)setBusy(false);}}
 async function createRequest(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");try{const r=await api<{id:string}>("/api/v1/requests",{method:"POST",body:JSON.stringify({categoryId,title:requestTitle,description:requestDescription,commune:requestCommune})});setNotice(`تم إرسال طلبك بنجاح: ${r.id}`);setCategoryId("");setRequestTitle("");setRequestDescription("");setRequestCommune("");await loadRequests();setView("home");}catch (x) { if (isStaleSessionRequest(x)) return;setError(x instanceof Error?x.message:"تعذر إرسال الطلب");}finally{setBusy(false);}}
 async function signOut(){requestsLoadRef.current+=1;setRequestsLoading(false);profileLoadRef.current+=1;addressesLoadRef.current+=1;notificationsLoadRef.current+=1;conversationsLoadRef.current+=1;conversationRequestRef.current+=1;activeConversationRef.current="";searchRequestRef.current+=1;quotesLoadRef.current={};await logout();setSession(null);setRequests([]);setQuotes({});setAddresses([]);setNotifications([]);setUnreadNotificationCount(0);setConversations([]);setMessages([]);setActiveConversation("");setServices([]);setReviews([]);setCustomerBio("");setPreferredLanguage("ar");setAddressLabel("المنزل");setAddressCommune("");setAddressLine("");setMessageBody("");setNotice("تم تسجيل الخروج.");setView("home");}

 const isCustomer=!!session?.user.roles.includes("customer");
 const renderArtisan=(a:Artisan)=><article className="artisan-card" key={a.offering_id}><div className="avatar avatar-placeholder"><svg className="avatar-placeholder-icon" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><circle cx="32" cy="21" r="12" fill="currentColor"/><path d="M10 57c1.8-13.2 10.2-20 22-20s20.2 6.8 22 20H10Z" fill="currentColor"/></svg><span className="avatar-availability" aria-label={a.is_available?"متاح":"غير متاح"} title={a.is_available?"متاح":"غير متاح"} style={{backgroundColor:a.is_available?"#16a34a":"#9ca3af"}}/></div><a className="card-content" href={`/customer/artisans/${encodeURIComponent(a.user_id)}`}><div className="card-title"><h3>{a.display_name}</h3><span>{a.commune}</span></div><b>{a.title}</b><p>{a.bio||a.description||"حرفي مسجل على منصة أمال"}</p><small>{a.years_experience} سنوات خبرة</small></a><div className="price">{a.price_min!=null?`من ${a.price_min} دج`:"السعر بالاتفاق"}</div><a className="ghost" href={`/customer/artisans/${encodeURIComponent(a.user_id)}`}>عرض الملف والتواصل</a>{isCustomer&&!a.is_showcase&&<button type="button" className="ghost" disabled={busy} onClick={e=>{e.stopPropagation();void toggleFavorite(a.user_id);}}>{favoriteArtisanIds.includes(a.user_id)?"إزالة من المفضّلة":"إضافة للمفضّلة"}</button>}</article>;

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

  <div className={view==="home"?"app-view":"app-view-hidden"}><>
   <section className="customer-hero" aria-labelledby="customer-hero-title">
    <div className="customer-hero-copy">
     <span className="eyebrow">AMAL · سطيف</span>
     <h1 id="customer-hero-title">{isCustomer?`أهلاً ${session?.user.displayName}`:<>المهارة المحلية، <em>أقرب إليك.</em></>}</h1>
     <p>{isCustomer?"تابع طلباتك وعروض الحرفيين وخدماتك الجارية من مكان واحد.":"اكتشف صُنّاع المهارة في منطقتك، شاهد أعمالهم، وتواصل معهم مباشرة."}</p>
     <div className="customer-hero-actions"><button type="button" className="primary" onClick={()=>go("explore")}>اكتشف الحرفيين <span aria-hidden="true">←</span></button><button type="button" className="customer-hero-secondary" onClick={()=>go("request")}>اطلب خدمة جديدة</button></div>
    </div>
    <div className="customer-hero-art" aria-hidden="true"><div className="customer-hero-orbit"></div><div className="customer-hero-monogram">أ</div></div>
   </section>

   {!session?<div className="empty-state"><h2>سجّل الدخول لمتابعة طلباتك</h2><p className="muted">تسجيل الدخول وإنشاء الحساب يتمان من أمال Core.</p><a className="primary" href={`${coreAppUrl}?returnTo=${encodeURIComponent(window.location.href)}`}>المتابعة إلى تسجيل الدخول</a></div>:<>
    <section className="section">
     <div className="section-head"><div><span className="eyebrow">متابعة التنفيذ</span><h2>الخدمات الجارية</h2></div><button type="button" className="ghost" onClick={()=>void loadRequests()}>تحديث</button></div>
     {services.map(v=><article className="request-panel" key={v.id}><div className="request-summary"><div><b>الخدمة #{v.id}</b><p>حالة التنفيذ: {v.status}</p><small>آخر تحديث: {new Date(v.updated_at||v.created_at).toLocaleString("ar-DZ")}</small></div><span className="status">{v.status}</span></div>{v.status==="in_progress"&&<button type="button" className="primary small" disabled={busy} onClick={()=>void completeService(v.id)}>تأكيد إتمام الخدمة</button>}{v.status==="completed"&&(reviews.some(x=>x.service_id===v.id)?<p className="notice">تم إرسال تقييمك لهذه الخدمة.</p>:<form onSubmit={e=>void submitReview(e,v.id)}><label>تقييم الخدمة<select required value={reviewRatings[v.id]??""} onChange={e=>setReviewRatings(x=>({...x,[v.id]:e.target.value}))}><option value="">اختر التقييم</option><option value="5">5 - ممتاز</option><option value="4">4 - جيد جداً</option><option value="3">3 - جيد</option><option value="2">2 - مقبول</option><option value="1">1 - ضعيف</option></select></label><label>تعليق (اختياري)<textarea maxLength={1000} value={reviewComments[v.id]??""} onChange={e=>setReviewComments(x=>({...x,[v.id]:e.target.value}))}/></label><button type="submit" className="primary small" disabled={busy||!reviewRatings[v.id]}>إرسال التقييم</button></form>)}</article>)}
     {!services.length&&<p className="muted">لا توجد خدمات متفق عليها بعد.</p>}
    </section>

    <section className="section">
     <div className="section-head"><div><span className="eyebrow">طلباتي</span><h2>طلباتي والعروض</h2></div><button type="button" className="ghost" onClick={()=>void loadRequests()}>تحديث</button></div>
     {requestsLoading&&<p className="muted" role="status" aria-live="polite">جارٍ تحميل طلباتك وخدماتك…</p>}
     {requests.map(r=><article className="request-panel" key={r.id}><div className="request-summary"><div><b>{r.title}</b><p>{r.description}</p><small>{r.commune} · {new Date(r.created_at).toLocaleDateString("ar-DZ")}</small></div><span className="status">{r.status}</span></div><div className="quote-list"><b>عروض الحرفيين ({(quotes[r.id]??[]).length})</b>{(quotes[r.id]??[]).map(q=><div className="quote-row" key={q.id}><div><strong>{q.artisan_name??"حرفي على أمال"}</strong><small>{q.artisan_commune??"—"} · {q.estimated_days? q.estimated_days+" يوم":"المدة حسب الاتفاق"}</small><p>{q.description}</p></div><div className="quote-decision"><strong>{q.amount} دج</strong><span>{q.status}</span>{q.status==="pending"&&<><button type="button" className="primary small" disabled={busy||r.status==="accepted"} onClick={()=>void decide(q.id,"accepted")}>قبول العرض</button><button type="button" className="danger" disabled={busy} onClick={()=>void decide(q.id,"rejected")}>رفض</button></>}</div></div>)}{!(quotes[r.id]??[]).length&&<p className="muted">لم تصل عروض لهذا الطلب بعد.</p>}{r.status==="accepted"&&<button type="button" className="ghost" disabled={busy} onClick={()=>void startConversation(r.id)}>مراسلة الحرفي</button>}</div></article>)}
     {!requests.length&&!requestsLoading&&<div className="empty"><b>لم ترسل أي طلب بعد</b><p><button type="button" className="ghost" onClick={()=>go("request")}>أرسل طلبك الأول</button></p></div>}
    </section>
   </>}
  </></div>

  <section className={"section "+(view==="explore"?"":"app-view-hidden")}>
   {!directoryCategoryId?<>
    <div className="section-head"><div><span className="eyebrow">دليل الحرفيين</span><h2>اختر التخصص</h2><p className="muted">اختر المجال الذي تبحث عنه لعرض الحرفيين المتخصصين فيه.</p></div></div>
    <div className="category-grid">{categories.map((category,index)=><button type="button" className="category-tile" key={category.id} onClick={()=>{setDirectoryCategoryId(category.id);void searchByCategory(category.id);}}><span className="category-tile-photo" role="img" aria-label={`صورة تمثل تخصص ${category.nameAr}`} style={{backgroundPosition:categoryPhotoPosition(category.nameAr,index)}}/><span className="category-tile-copy"><strong>{category.nameAr}</strong><small>استكشف الحرفيين في هذا التخصص</small></span><span className="category-tile-arrow" aria-hidden="true">←</span></button>)}</div>
    {!categories.length&&<div className="empty"><b>جارٍ تحميل التخصصات أو لا توجد تخصصات مفعّلة.</b></div>}
    <div className="directory-search">
     <div className="section-head"><div><span className="eyebrow">بحث مباشر</span><h2>ابحث عن حرفي</h2></div></div>
     <form className="searchbar" onSubmit={search}><input aria-label="الخدمة أو اسم الحرفي" placeholder="ما الخدمة التي تحتاجها؟" value={query} onChange={e=>setQuery(e.target.value)}/><input aria-label="البلدية" placeholder="البلدية" value={commune} onChange={e=>setCommune(e.target.value)}/><select aria-label="التخصص" value={searchCategoryId} onChange={e=>setSearchCategoryId(e.target.value)}><option value="">كل التخصصات</option>{categories.map(c=><option key={c.id} value={c.id}>{c.nameAr}</option>)}</select><button type="submit" disabled={busy}>{busy?"جارٍ البحث…":"بحث"}</button></form>
     {hasSearched&&<><p className="result-count">عدد النتائج: {items.length}</p><div className="results">{items.map(renderArtisan)}</div>{!items.length&&<div className="empty"><b>لا توجد نتائج مطابقة</b></div>}</>}
    </div>
   </>:<>
    <div className="section-head category-results-head"><div><span className="eyebrow">التخصص المختار</span><h2>{categories.find(c=>c.id===searchCategoryId)?.nameAr??"الحرفيون"}</h2><p className="muted">الحرفيون المتخصصون في هذا المجال.</p></div><button type="button" className="ghost" onClick={()=>{setDirectoryCategoryId("");setSearchCategoryId("");setItems([]);setHasSearched(false);setQuery("");setCommune("");}}>العودة إلى التخصصات</button></div>
    <form className="searchbar" onSubmit={search}><input aria-label="اسم الحرفي أو الخدمة" placeholder="ابحث باسم الحرفي أو الخدمة" value={query} onChange={e=>setQuery(e.target.value)}/><input aria-label="البلدية" placeholder="تصفية حسب البلدية" value={commune} onChange={e=>setCommune(e.target.value)}/><button type="submit" disabled={busy}>{busy?"جارٍ البحث…":"بحث"}</button></form>
    {hasSearched&&<p className="result-count" aria-live="polite">عدد النتائج: {items.length}</p>}
    <div className="results">{items.map(renderArtisan)}</div>
    {hasSearched&&!items.length&&<div className="empty"><b>لا يوجد حرفيون في هذا التخصص حالياً</b><p>يمكنك العودة إلى التخصصات واختيار مجال آخر.</p></div>}
   </>}
  </section>

  <section className={"section "+(view==="request"?"":"app-view-hidden")}>
   <div className="section-head"><div><span className="eyebrow">طلب جديد</span><h2>اشرح لنا ما تحتاجه</h2></div></div>
   <div className="account-card request-card">{isCustomer?<form onSubmit={createRequest}><label>نوع الخدمة<select required value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">اختر التصنيف</option>{categories.map(c=><option key={c.id} value={c.id}>{c.nameAr}</option>)}</select></label><label>عنوان الطلب<input required minLength={4} maxLength={120} value={requestTitle} onChange={e=>setRequestTitle(e.target.value)} placeholder="مثلاً: إصلاح تسرب ماء"/></label><label>التفاصيل<textarea required minLength={10} maxLength={3000} value={requestDescription} onChange={e=>setRequestDescription(e.target.value)}/></label><label>البلدية<input required minLength={2} value={requestCommune} onChange={e=>setRequestCommune(e.target.value)} placeholder="بلدية التدخل"/></label><p className="request-draft-status" role="status">تُحفظ مسودتك تلقائياً على هذا الجهاز لهذا الحساب.</p><button type="submit" className="primary" disabled={busy||!categoryId}>إرسال الطلب</button></form>:<p>سجّل الدخول بحساب زبون لتتمكن من إرسال طلب خدمة ومتابعته.</p>}</div>
  </section>

  <section className={"section "+(view==="notifications"?"":"app-view-hidden")}>
   <div className="section-head"><div><span className="eyebrow">التنبيهات</span><h2>إشعاراتك ({notifications.filter(n=>!n.read_at).length} غير مقروءة)</h2></div><button type="button" className="ghost" onClick={()=>void loadNotifications()}>تحديث</button></div>
   {!session?<p className="muted">سجّل الدخول لعرض إشعاراتك.</p>:<div className="notification-list" aria-live="polite">{notifications.map(n=><article className={n.read_at?"notification-item":"notification-item unread"} key={n.id}><div><b>{n.title}</b><p>{n.body}</p><small>{new Date(n.created_at).toLocaleString("ar-DZ")}</small></div>{!n.read_at&&<button type="button" className="ghost" onClick={()=>void markNotificationRead(n.id)}>تعليم كمقروء</button>}</article>)}{!notifications.length&&<p className="muted">لا توجد إشعارات حالياً.</p>}</div>}
  </section>

  <section className={"section "+(view==="messages"?"":"app-view-hidden")}>
   <div className="section-head"><div><span className="eyebrow">تواصل مباشر</span><h2>محادثاتك مع الحرفيين</h2></div><div><button type="button" className="ghost" onClick={()=>void toggleHiddenConversationView()}>{showHiddenConversations?"عرض المحادثات":"المحادثات المخفية"}</button><button type="button" className="ghost" onClick={()=>void (showHiddenConversations?loadHiddenConversations():loadConversations())}>تحديث</button></div></div>
   {!session?<p className="muted">سجّل الدخول لعرض المحادثات.</p>:<>
    <div className="conversation-list">{(showHiddenConversations?hiddenConversations:conversations).map(c=><div className="conversation-item" key={c.id}><button type="button" className={activeConversation===c.id?"conversation-item active":"conversation-item"} onClick={()=>void openConversation(c.id)}>{c.request_id?`طلب #${c.request_id.slice(-8)}`:`محادثة مع ${c.artisan_name??"الحرفي"}`}</button>{showHiddenConversations?<button type="button" className="ghost" disabled={busy} onClick={()=>void restoreConversation(c.id)}>استعادة</button>:<button type="button" className="ghost" disabled={busy} onClick={()=>void hideConversation(c.id)}>إخفاء</button>}</div>)}</div>
    {activeConversation&&<div className="chat-panel"><div className="chat-messages">{messages.map(m=><article className={m.sender_id===session.user.id?"chat-message mine":"chat-message"} key={m.id}><p>{m.body}</p><small>{new Date(m.created_at).toLocaleString("ar-DZ")}</small></article>)}</div><form className="chat-compose" onSubmit={sendMessage}><input aria-label="رسالتك" maxLength={4000} value={messageBody} onChange={e=>{messageDraftVersionRef.current+=1;setMessageBody(e.target.value);}} placeholder="اكتب رسالتك…"/><button type="submit" className="primary" disabled={busy||!messageBody.trim()}>إرسال</button></form></div>}
   </>}
  </section>

  <section className={"account-section "+(view==="account"?"":"app-view-hidden")}>
   <div><span className="eyebrow">مساحة الزبون</span><h2>حسابك، وخدماتك في مكان واحد.</h2><p>تسجيل الدخول وإنشاء الحساب يتمان حصرياً من أمال Core.</p></div>
   <div className="account-card">{session?<><h3>مرحباً، {session.user.displayName}</h3><p>{session.user.phone}</p><button type="button" className="primary" onClick={()=>void signOut()}>تسجيل الخروج</button><div className="address-manager"><h3>تفضيلات حسابك</h3><form onSubmit={saveCustomerProfile}><label>لغة الواجهة<select value={preferredLanguage} onChange={e=>setPreferredLanguage(e.target.value as "ar"|"fr")}><option value="ar">العربية</option><option value="fr">Français</option></select></label><label>نبذة عنك<textarea maxLength={500} value={customerBio} onChange={e=>setCustomerBio(e.target.value)} placeholder="معلومات تساعد الحرفيين على فهم طلباتك"/></label><button type="submit" className="primary" disabled={busy}>حفظ التفضيلات</button></form><h3>عناوين الخدمة المحفوظة</h3>{addresses.map(address=><article className="address-row" key={address.id}><div><b>{address.label} · {address.commune}</b><p>{address.addressLine}</p>{address.isDefault&&<small>العنوان الافتراضي</small>}</div><div>{!address.isDefault&&<button type="button" className="ghost" disabled={busy} onClick={()=>void setDefaultAddress(address.id)}>تعيين افتراضي</button>}<button type="button" className="danger" disabled={busy} onClick={()=>void deleteAddress(address.id)}>حذف</button></div></article>)}<form onSubmit={createAddress}><label>تسمية العنوان<input required minLength={2} maxLength={40} value={addressLabel} onChange={e=>setAddressLabel(e.target.value)}/></label><label>البلدية<input required minLength={2} maxLength={100} value={addressCommune} onChange={e=>setAddressCommune(e.target.value)}/></label><label>العنوان التفصيلي<input required minLength={5} maxLength={250} value={addressLine} onChange={e=>setAddressLine(e.target.value)}/></label><button type="submit" className="primary" disabled={busy}>إضافة عنوان</button></form></div></>:<a className="primary" href={`${coreAppUrl}?returnTo=${encodeURIComponent(window.location.href)}`}>المتابعة إلى تسجيل الدخول في Core</a>}</div>
  </section>

  {session&&<SupportCenter request={api} />}

  <nav className="customer-mobile-nav app-bottom-nav" aria-label="التنقل السفلي">{tabs.map(t=><button type="button" key={t.view} className={view===t.view?"active":""} aria-current={view===t.view?"page":undefined} onClick={()=>go(t.view)}><span aria-hidden="true">{t.icon}</span><small>{t.label}</small></button>)}</nav>
  <footer>أمال © 2026 <span>من سطيف، لكل الجزائر.</span></footer>
 </main>;
}
