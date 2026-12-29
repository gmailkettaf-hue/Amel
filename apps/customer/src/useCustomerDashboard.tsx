import { useEffect, useRef, useState } from "react";
import { api, isStaleSessionRequest, logout, restoreSession, type AmalSession } from "@amal/ui";
import type { View, Category, Artisan, RequestRow, Quote, Service, Review, Conversation, Message, Notification, Address, CustomerProfile } from "./types";

/** Owns customer data, navigation state, and customer actions. */
export function useCustomerDashboard() {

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
  }).catch(cause=>{if(active&&!isStaleSessionRequest(cause))setError(cause instanceof Error?cause.message:"تعذر استعادة الجلسة. أعد المحاولة.");}).finally(()=>{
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

 
  return {
    session,
    view,
    categories,
    categoryId,
    items,
    requests,
    quotes,
    services,
    reviews,
    reviewRatings,
    reviewComments,
    notifications,
    unreadNotificationCount,
    addresses,
    preferredLanguage,
    customerBio,
    addressLabel,
    addressCommune,
    addressLine,
    conversations,
    hiddenConversations,
    showHiddenConversations,
    favoriteArtisanIds,
    messages,
    activeConversation,
    messageBody,
    query,
    commune,
    searchCategoryId,
    directoryCategoryId,
    hasSearched,
    requestTitle,
    requestDescription,
    requestCommune,
    requestDraftOwner,
    busy,
    requestsLoading,
    error,
    notice,
    setSession,
    setView,
    setCategories,
    setCategoryId,
    setItems,
    setRequests,
    setQuotes,
    setServices,
    setReviews,
    setReviewRatings,
    setReviewComments,
    setNotifications,
    setUnreadNotificationCount,
    setAddresses,
    setPreferredLanguage,
    setCustomerBio,
    setAddressLabel,
    setAddressCommune,
    setAddressLine,
    setConversations,
    setHiddenConversations,
    setShowHiddenConversations,
    setFavoriteArtisanIds,
    setMessages,
    setActiveConversation,
    setMessageBody,
    setQuery,
    setCommune,
    setSearchCategoryId,
    setDirectoryCategoryId,
    setHasSearched,
    setRequestTitle,
    setRequestDescription,
    setRequestCommune,
    setRequestDraftOwner,
    setBusy,
    setRequestsLoading,
    setError,
    setNotice,
    messageDraftVersionRef,
    loadRequests,
    loadProfile,
    loadAddresses,
    loadNotifications,
    saveCustomerProfile,
    createAddress,
    setDefaultAddress,
    deleteAddress,
    markNotificationRead,
    loadConversations,
    loadFavorites,
    toggleFavorite,
    loadHiddenConversations,
    hideConversation,
    restoreConversation,
    toggleHiddenConversationView,
    startConversation,
    openConversation,
    sendMessage,
    loadQuotes,
    completeService,
    submitReview,
    decide,
    search,
    searchByCategory,
    createRequest,
    signOut,
    go,
    categoryPhotoPosition,
    isCustomer,
    renderArtisan
  };
}

export type CustomerDashboardState = ReturnType<typeof useCustomerDashboard>;
