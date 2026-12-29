import { useCustomerSearch } from "./useCustomerSearch";
import { useCustomerFavorites } from "./useCustomerFavorites";
import { useCustomerServiceActions } from "./useCustomerServiceActions";
import { useEffect, useRef, useState } from "react";
import { api, isStaleSessionRequest, logout, restoreSession, type AmalSession } from "@amal/ui";
import type { View, Category, Artisan, RequestRow, Quote, Service, Review } from "./types";
import { useCustomerProfile } from "./useCustomerProfile";
import { useCustomerNotifications } from "./useCustomerNotifications";
import { useCustomerConversations } from "./useCustomerConversations";

/** Owns customer data, navigation state, and customer actions. */
export function useCustomerDashboard() {

 const requestsLoadRef=useRef(0);
 const [session,setSession]=useState<AmalSession|null>(null);
 const [view,setView]=useState<View>("home");
 const go=(next:View)=>{setView(next);window.scrollTo({top:0,behavior:"smooth"});};
 const categoryPhotoPosition=(name:string,index:number)=>{const n=name.toLowerCase();if(/نجار|نجارة|خشب|منجور/.test(n))return "50% 0%";if(/كهرب|كهرباء/.test(n))return "0% 0%";if(/لحام|حداد|حدادة|معادن/.test(n))return "100% 0%";if(/سباك|سباكة|ماء|صحي/.test(n))return "0% 100%";if(/تبريد|تكييف|تدفئة/.test(n))return "50% 100%";if(/ميكانيك|سيارات|ميكانيكي/.test(n))return "100% 100%";return ["0% 0%","50% 0%","100% 0%","0% 100%","50% 100%","100% 100%"][index%6];};
 const {notifications,unreadNotificationCount,setNotifications,setUnreadNotificationCount,loadNotifications,markNotificationRead,clearNotifications}=useCustomerNotifications(setError);
 const {conversations,hiddenConversations,showHiddenConversations,messages,activeConversation,messageBody,setConversations,setHiddenConversations,setShowHiddenConversations,setMessages,setActiveConversation,setMessageBody,messageDraftVersionRef,loadConversations,loadHiddenConversations,hideConversation,restoreConversation,toggleHiddenConversationView,startConversation,openConversation,sendMessage,invalidateConversationRequests,clearConversationState}=useCustomerConversations({onError:setError,setBusy,setView});
 const profile=useCustomerProfile({setBusy,setError,setNotice});
 const [categories,setCategories]=useState<Category[]>([]),[categoryId,setCategoryId]=useState(""),[requests,setRequests]=useState<RequestRow[]>([]),[services,setServices]=useState<Service[]>([]),[reviews,setReviews]=useState<Review[]>([]),[reviewRatings,setReviewRatings]=useState<Record<string,string>>({}),[reviewComments,setReviewComments]=useState<Record<string,string>>({});
 const [requestTitle,setRequestTitle]=useState(""),[requestDescription,setRequestDescription]=useState(""),[requestCommune,setRequestCommune]=useState(""),[requestDraftOwner,setRequestDraftOwner]=useState(""),[busy,setBusy]=useState(false),[requestsLoading,setRequestsLoading]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const searchState=useCustomerSearch({setBusy,setError});
 const favorites=useCustomerFavorites({setBusy,setError});
 const serviceActions=useCustomerServiceActions({categoryId,requestTitle,requestDescription,requestCommune,reviewRatings,reviewComments,setCategoryId,setRequestTitle,setRequestDescription,setRequestCommune,setRequests,setBusy,setError,setNotice,setView,loadRequests});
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
 async function loadRequests(){const requestId=++requestsLoadRef.current;setRequestsLoading(true);try{const [r,v,w]=await Promise.all([api<{requests:RequestRow[]}>("/api/v1/requests/me"),api<{services:Service[]}>("/api/v1/services/me"),api<{reviews:Review[]}>("/api/v1/reviews/me")]);if(requestId!==requestsLoadRef.current)return;setRequests(r.requests??[]);setServices(v.services??[]);setReviews(w.reviews??[]);void loadConversations();void loadNotifications();void profile.loadAddresses();void profile.loadProfile();void favorites.loadFavorites();for(const row of r.requests??[]){void serviceActions.loadQuotes(row.id);}}catch (e) { if (isStaleSessionRequest(e)) return;if(requestId===requestsLoadRef.current)setError(e instanceof Error?e.message:"تعذر تحميل طلباتك");}finally{if(requestId===requestsLoadRef.current)setRequestsLoading(false);}}
 async function signOut(){requestsLoadRef.current+=1;setRequestsLoading(false);profile.invalidateRequests();invalidateConversationRequests();searchState.invalidateSearch();serviceActions.resetQuotes();await logout();setSession(null);setRequests([]);profile.reset();favorites.clearFavorites();clearNotifications();clearConversationState();setServices([]);setReviews([]);setNotice("تم تسجيل الخروج.");setView("home");}

 const isCustomer=!!session?.user.roles.includes("customer");

 
  return {
    session,
    view,
    categories,
    categoryId,
    items:searchState.items,
    requests,
    quotes:serviceActions.quotes,
    services,
    reviews,
    reviewRatings,
    reviewComments,
    notifications,
    unreadNotificationCount,
    addresses:profile.addresses,
    preferredLanguage:profile.preferredLanguage,
    customerBio:profile.customerBio,
    addressLabel:profile.addressLabel,
    addressCommune:profile.addressCommune,
    addressLine:profile.addressLine,
    conversations,
    hiddenConversations,
    showHiddenConversations,
    favoriteArtisanIds:favorites.favoriteArtisanIds,
    messages,
    activeConversation,
    messageBody,
    query:searchState.query,
    commune:searchState.commune,
    searchCategoryId:searchState.searchCategoryId,
    directoryCategoryId:searchState.directoryCategoryId,
    hasSearched:searchState.hasSearched,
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
    setItems:searchState.setItems,
    setRequests,
    setQuotes:serviceActions.setQuotes,
    setServices,
    setReviews,
    setReviewRatings,
    setReviewComments,
    setNotifications,
    setUnreadNotificationCount,
    setAddresses:profile.setAddresses,
    setPreferredLanguage:profile.setPreferredLanguage,
    setCustomerBio:profile.setCustomerBio,
    setAddressLabel:profile.setAddressLabel,
    setAddressCommune:profile.setAddressCommune,
    setAddressLine:profile.setAddressLine,
    setConversations,
    setHiddenConversations,
    setShowHiddenConversations,
    setFavoriteArtisanIds:favorites.setFavoriteArtisanIds,
    setMessages,
    setActiveConversation,
    setMessageBody,
    setQuery:searchState.setQuery,
    setCommune:searchState.setCommune,
    setSearchCategoryId:searchState.setSearchCategoryId,
    setDirectoryCategoryId:searchState.setDirectoryCategoryId,
    setHasSearched:searchState.setHasSearched,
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
    loadProfile:profile.loadProfile,
    loadAddresses:profile.loadAddresses,
    loadNotifications,
    saveCustomerProfile:profile.saveCustomerProfile,
    createAddress:profile.createAddress,
    setDefaultAddress:profile.setDefaultAddress,
    deleteAddress:profile.deleteAddress,
    markNotificationRead,
    loadConversations,
    loadFavorites:favorites.loadFavorites,
    toggleFavorite:favorites.toggleFavorite,
    loadHiddenConversations,
    hideConversation,
    restoreConversation,
    toggleHiddenConversationView,
    startConversation,
    openConversation,
    sendMessage,
    loadQuotes:serviceActions.loadQuotes,
    completeService:serviceActions.completeService,
    submitReview:serviceActions.submitReview,
    decide:serviceActions.decide,
    search:searchState.search,
    searchByCategory:searchState.searchByCategory,
    createRequest:serviceActions.createRequest,
    signOut,
    go,
    categoryPhotoPosition,
    isCustomer
  };
}

export type CustomerDashboardState = ReturnType<typeof useCustomerDashboard>;
