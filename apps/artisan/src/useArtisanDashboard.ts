import { useEffect, useRef, useState } from "react";
import { api, isStaleSessionRequest, logout, restoreSession, type AmalSession } from "@amal/ui";
import type { Profile, Offering, Category, RequestRow, Service, Conversation, Message, Notification, PortfolioItem } from "./types";
import { useArtisanMutations } from "./useArtisanMutations";

/** Owns artisan profile, services, requests, and communication state. */
export function useArtisanDashboard() {

const [view,setView]=useState<"home"|"portfolio"|"messages"|"requests"|"notifications"|"profile">("home");
const go=(next:typeof view)=>{setView(next);window.scrollTo({top:0,behavior:"smooth"});};
const vc=(v:typeof view)=>view===v?"":" app-view-hidden";
const conversationRequestRef=useRef(0),activeConversationRef=useRef(""),loadRequestRef=useRef(0);const messageDraftVersionRef=useRef(0);const [session,setSession]=useState<AmalSession|null>(null);const [notifications,setNotifications]=useState<Notification[]>([]),[unreadNotificationCount,setUnreadNotificationCount]=useState(0);const [conversations,setConversations]=useState<Conversation[]>([]),[messages,setMessages]=useState<Message[]>([]),[activeConversation,setActiveConversation]=useState(""),[messageBody,setMessageBody]=useState("");const [profile,setProfile]=useState<Profile|null>(null),[offerings,setOfferings]=useState<Offering[]>([]),[portfolio,setPortfolio]=useState<PortfolioItem[]>([]),[categories,setCategories]=useState<Category[]>([]),[requests,setRequests]=useState<RequestRow[]>([]),[services,setServices]=useState<Service[]>([]),[categoryId,setCategoryId]=useState(""),[title,setTitle]=useState(""),[description,setDescription]=useState(""),[priceMin,setPriceMin]=useState(""),[priceMax,setPriceMax]=useState(""),[requestCommuneFilter,setRequestCommuneFilter]=useState(""),[displayName,setDisplayName]=useState(""),[commune,setCommune]=useState(""),[bio,setBio]=useState(""),[years,setYears]=useState("0"),[quoteAmount,setQuoteAmount]=useState<Record<string,string>>({}),[quoteDays,setQuoteDays]=useState<Record<string,string>>({}),[quoteText,setQuoteText]=useState<Record<string,string>>({}),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
useEffect(()=>{void restoreSession().then(async s=>{if(!s)return;if(s.user.roles.includes("artisan")){setSession(s);void load();}else{await logout();}}).catch(cause=>{if(!isStaleSessionRequest(cause))setError(cause instanceof Error?cause.message:"تعذر استعادة الجلسة. أعد المحاولة.");});},[]);
async function load(){const requestId=++loadRequestRef.current;setBusy(true);setError("");try{const [p,o,c,r,v,m,n,unread,portfolioResult]=await Promise.all([api<Profile>("/api/v1/artisans/me"),api<{offerings:Offering[]}>("/api/v1/artisans/me/offerings"),api<{categories:Category[]}>("/api/v1/catalog/categories"),api<{requests:RequestRow[]}>("/api/v1/requests/open"),api<{services:Service[]}>("/api/v1/services/me"),api<{conversations:Conversation[]}>("/api/v1/conversations"),api<{notifications:Notification[]}>("/api/v1/notifications"),api<{count:number}>("/api/v1/notifications/unread-count"),api<{items:PortfolioItem[]}>("/api/v1/artisans/me/portfolio")]);if(requestId!==loadRequestRef.current)return;setProfile(p);setOfferings(o.offerings);setPortfolio(portfolioResult.items??[]);setCategories(c.categories);setRequests(r.requests);setServices(v.services);setConversations(m.conversations);setNotifications(n.notifications);setUnreadNotificationCount(unread.count);setCategoryId(v=>v||c.categories[0]?.id||"");setDisplayName(p.displayName??"");setBio(p.bio??"");setCommune(p.commune);setYears(String(p.yearsExperience??0));}catch (e) { if (isStaleSessionRequest(e)) return;if(requestId===loadRequestRef.current)setError(e instanceof Error?e.message:"تعذر تحميل البيانات");}finally{if(requestId===loadRequestRef.current)setBusy(false);}}
const mutations=useArtisanMutations({profile,displayName,bio,commune,years,categoryId,title,description,priceMin,priceMax,quoteAmount,quoteDays,quoteText,setBusy,setError,setNotice,setProfile,setTitle,setDescription,setPriceMin,setPriceMax,setRequests,load});
async function markNotificationRead(id:string){try{await api(`/api/v1/notifications/${id}/read`,{method:"PATCH"});const wasUnread=notifications.some(n=>n.id===id&&!n.read_at);setNotifications(rows=>rows.map(n=>n.id===id?{...n,read_at:Date.now()}:n));if(wasUnread)setUnreadNotificationCount(count=>Math.max(0,count-1));}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر تحديث الإشعار");}}
async function openConversation(id:string){const requestId=++conversationRequestRef.current;if(activeConversationRef.current!==id){messageDraftVersionRef.current+=1;setMessageBody("");}activeConversationRef.current=id;setActiveConversation(id);setMessages([]);try{const r=await api<{messages:Message[]}>(`/api/v1/conversations/${id}/messages`);if(requestId===conversationRequestRef.current&&activeConversationRef.current===id)setMessages(r.messages);}catch (e) { if (isStaleSessionRequest(e)) return;if(requestId===conversationRequestRef.current)setError(e instanceof Error?e.message:"تعذر تحميل الرسائل");}}
async function sendMessage(e:React.FormEvent){e.preventDefault();const targetConversationId=activeConversationRef.current;const messageToSend=messageBody.trim();const draftVersion=messageDraftVersionRef.current;if(!targetConversationId||!messageToSend)return;setBusy(true);setError("");try{await api(`/api/v1/conversations/${targetConversationId}/messages`,{method:"POST",body:JSON.stringify({body:messageToSend})});if(activeConversationRef.current===targetConversationId){if(messageDraftVersionRef.current===draftVersion){messageDraftVersionRef.current+=1;setMessageBody("");}await openConversation(targetConversationId);}await load();}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر إرسال الرسالة");}finally{setBusy(false);}}
async function signOut(){loadRequestRef.current+=1;conversationRequestRef.current+=1;activeConversationRef.current="";await logout();setSession(null);setNotifications([]);setConversations([]);setMessages([]);setActiveConversation("");setProfile(null);setOfferings([]);setPortfolio([]);setCategories([]);setRequests([]);setServices([]);setDisplayName("");setBio("");setCommune("");setYears("0");setTitle("");setDescription("");setPriceMin("");setPriceMax("");setRequestCommuneFilter("");setQuoteAmount({});setQuoteDays({});setQuoteText({});setMessageBody("");}
 
  return {
    view,
    session,
    notifications,
    unreadNotificationCount,
    conversations,
    messages,
    activeConversation,
    messageBody,
    profile,
    offerings,
    portfolio,
    categories,
    requests,
    services,
    categoryId,
    title,
    description,
    priceMin,
    priceMax,
    requestCommuneFilter,
    displayName,
    commune,
    bio,
    years,
    quoteAmount,
    quoteDays,
    quoteText,
    error,
    notice,
    busy,
    setView,
    setSession,
    setNotifications,
    setUnreadNotificationCount,
    setConversations,
    setMessages,
    setActiveConversation,
    setMessageBody,
    setProfile,
    setOfferings,
    setPortfolio,
    setCategories,
    setRequests,
    setServices,
    setCategoryId,
    setTitle,
    setDescription,
    setPriceMin,
    setPriceMax,
    setRequestCommuneFilter,
    setDisplayName,
    setCommune,
    setBio,
    setYears,
    setQuoteAmount,
    setQuoteDays,
    setQuoteText,
    setError,
    setNotice,
    setBusy,
    messageDraftVersionRef,
    load,
    markNotificationRead,
    openConversation,
    sendMessage,
    signOut,
    submitForReview:mutations.submitForReview,
    save:mutations.save,
    toggleAvailability:mutations.toggleAvailability,
    add:mutations.add,
    remove:mutations.remove,
    updateService:mutations.updateService,
    updatePortfolioItem:mutations.updatePortfolioItem,
    deletePortfolioItem:mutations.deletePortfolioItem,
    submitQuote:mutations.submitQuote,
    go,
    vc
  };
}

export type ArtisanDashboardState = ReturnType<typeof useArtisanDashboard>;
