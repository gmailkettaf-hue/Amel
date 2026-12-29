import { useEffect, useRef, useState } from "react";
import { api, isStaleSessionRequest, logout, restoreSession, type AmalSession } from "@amal/ui";
import type { Notification, Case, PendingReel, PendingArtisan, PublicationAudit, PendingCampaign, AdminUser, DeadLetter, OutboxSummary, ReelReport, PortfolioComment, CatalogCategory, CatalogItem, AuditLog, PlatformMetrics } from "./types";

/** Owns the admin dashboard state and its server-side actions. */
export function useAdminDashboard() {

const [view,setView]=useState<"overview"|"moderation"|"people"|"catalog"|"ops">("overview");
const go=(next:typeof view)=>{setView(next);window.scrollTo({top:0,behavior:"smooth"});};
const vc=(v:typeof view)=>view===v?"":" app-view-hidden";const loadRequestRef=useRef(0);const [notifications,setNotifications]=useState<Notification[]>([]),[artisanReviewQueue,setArtisanReviewQueue]=useState<PendingArtisan[]>([]),[artisanReviewReason,setArtisanReviewReason]=useState(""),[session,setSession]=useState<AmalSession|null>(null),[cases,setCases]=useState<Case[]>([]),[pendingReels,setPendingReels]=useState<PendingReel[]>([]),[reelReports,setReelReports]=useState<ReelReport[]>([]),[portfolioComments,setPortfolioComments]=useState<PortfolioComment[]>([]),[publicationAudit,setPublicationAudit]=useState<PublicationAudit[]>([]),[pendingCampaigns,setPendingCampaigns]=useState<PendingCampaign[]>([]),[managedCampaigns,setManagedCampaigns]=useState<PendingCampaign[]>([]),[users,setUsers]=useState<AdminUser[]>([]),[deadLetters,setDeadLetters]=useState<DeadLetter[]>([]),[outboxSummary,setOutboxSummary]=useState<OutboxSummary|null>(null),[catalogCategories,setCatalogCategories]=useState<CatalogCategory[]>([]),[catalogItems,setCatalogItems]=useState<CatalogItem[]>([]),[auditLog,setAuditLog]=useState<AuditLog[]>([]), [metrics,setMetrics]=useState<PlatformMetrics|null>(null),[newArtisanName,setNewArtisanName]=useState(""),[newArtisanBio,setNewArtisanBio]=useState(""),[newArtisanCommune,setNewArtisanCommune]=useState(""),[newArtisanAddress,setNewArtisanAddress]=useState(""),[newArtisanYears,setNewArtisanYears]=useState("0"),[newArtisanCategory,setNewArtisanCategory]=useState(""),[newArtisanService,setNewArtisanService]=useState(""),[newArtisanDescription,setNewArtisanDescription]=useState(""),[categoryNameAr,setCategoryNameAr]=useState(""),[categoryNameFr,setCategoryNameFr]=useState(""),[categorySlug,setCategorySlug]=useState(""),[itemCategoryId,setItemCategoryId]=useState(""),[itemNameAr,setItemNameAr]=useState(""),[itemNameFr,setItemNameFr]=useState(""),[itemSlug,setItemSlug]=useState(""),[filter,setFilter]=useState("open"),[query,setQuery]=useState(""),[error,setError]=useState(""),[partialErrors,setPartialErrors]=useState<string[]>([]),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
useEffect(()=>{void restoreSession().then(async s=>{if(!s)return;if(s.user.roles.some(r=>r==="admin"||r==="super_admin")){setSession(s);void load();}else{await logout();}}).catch(()=>{});},[]);
async function load(){
 const requestId=++loadRequestRef.current;
 const isCurrent=()=>requestId===loadRequestRef.current;
 setBusy(true);setError("");setPartialErrors([]);
 try{
  const [moderation,notificationResult]=await Promise.all([
   api<{cases:Case[]}>("/api/v1/admin/moderation"),
   api<{notifications:Notification[]}>("/api/v1/notifications")
  ]);
  if(!isCurrent())return;
  setCases(moderation.cases??[]);setNotifications(notificationResult.notifications??[]);
  try{const result=await api<{items:PendingArtisan[]}>("/api/v1/admin/artisans");if(!isCurrent())return;setArtisanReviewQueue(result.items??[]);}catch(error){if(isStaleSessionRequest(error))return;if(isCurrent()){setArtisanReviewQueue([]);setPartialErrors(current=>[...current,"مراجعة ملفات الحرفيين"]);}}
  try{const result=await api<{items:PendingReel[]}>("/api/v1/admin/reels/pending");if(!isCurrent())return;setPendingReels(result?.items??[]);}catch (error) { if (isStaleSessionRequest(error)) return;if(isCurrent()){setPendingReels([]);setPartialErrors(current=>[...current,"مراجعة Reels"]);}}
  if(!isCurrent())return;
  try{const result=await api<{items:ReelReport[]}>("/api/v1/admin/reels/reports");if(!isCurrent())return;setReelReports(result?.items??[]);}catch (error) { if (isStaleSessionRequest(error)) return;if(isCurrent()){setReelReports([]);setPartialErrors(current=>[...current,"بلاغات Reels"]);}}
  if(!isCurrent())return;
  try{const result=await api<{items:PortfolioComment[]}>("/api/v1/admin/artisan-portfolio/comments");if(!isCurrent())return;setPortfolioComments(result?.items??[]);}catch (error) { if (isStaleSessionRequest(error)) return;if(isCurrent()){setPortfolioComments([]);setPartialErrors(current=>[...current,"تعليقات معرض الحرفيين"]);}}
  if(!isCurrent())return;
  try{const result=await api<{items:PublicationAudit[]}>("/api/v1/admin/reels/publication-audit");if(!isCurrent())return;setPublicationAudit(result?.items??[]);}catch (error) { if (isStaleSessionRequest(error)) return;if(isCurrent()){setPublicationAudit([]);setPartialErrors(current=>[...current,"سجل نشر Reels"]);}}
  if(!isCurrent())return;
  try{const result=await api<{campaigns:PendingCampaign[]}>("/api/v1/advertising/admin/pending");if(!isCurrent())return;setPendingCampaigns(result?.campaigns??[]);}catch (error) { if (isStaleSessionRequest(error)) return;if(isCurrent()){setPendingCampaigns([]);setPartialErrors(current=>[...current,"مراجعة الإعلانات"]);}}
  try{const result=await api<{campaigns:PendingCampaign[]}>("/api/v1/advertising/admin/campaigns");if(!isCurrent())return;setManagedCampaigns(result?.campaigns??[]);}catch (error) { if (isStaleSessionRequest(error)) return;if(isCurrent()){setManagedCampaigns([]);setPartialErrors(current=>[...current,"إدارة الإعلانات المنشورة"]);}}
  if(!isCurrent())return;
  try{const result=await api<{users:AdminUser[]}>("/api/v1/admin/users");if(!isCurrent())return;setUsers(result?.users??[]);}catch (error) { if (isStaleSessionRequest(error)) return;if(isCurrent()){setUsers([]);setPartialErrors(current=>[...current,"قائمة الحسابات"]);}}
  if(!isCurrent())return;
  try{
   const [result,summary]=await Promise.all([
    api<{items:DeadLetter[]}>("/api/v1/admin/outbox/dead-letters"),
    api<OutboxSummary>("/api/v1/admin/outbox/summary")
   ]);
   if(!isCurrent())return;
   setDeadLetters(result?.items??[]);setOutboxSummary(summary?.counts?summary:null);
  }catch (error) { if (isStaleSessionRequest(error)) return;if(isCurrent()){setDeadLetters([]);setOutboxSummary(null);setPartialErrors(current=>[...current,"أحداث Outbox"]);}}
  if(!isCurrent())return;
  try{
   const [categories,items]=await Promise.all([
    api<{categories:CatalogCategory[]}>("/api/v1/catalog/admin/categories"),
    api<{items:CatalogItem[]}>("/api/v1/catalog/admin/items")
   ]);
   if(!isCurrent())return;
   setCatalogCategories(categories.categories??[]);setCatalogItems(items.items??[]);
   setItemCategoryId(current=>categories.categories?.some(item=>item.id===current&&item.isActive)?current:categories.categories?.find(item=>item.isActive)?.id||"");
  }catch (error) { if (isStaleSessionRequest(error)) return;if(isCurrent()){setCatalogCategories([]);setCatalogItems([]);setPartialErrors(current=>[...current,"الكتالوج"]);}}
  if(!isCurrent())return;
  try{const result=await api<{items:AuditLog[]}>("/api/v1/admin/audit");if(!isCurrent())return;setAuditLog(result?.items??[]);}catch (error) { if (isStaleSessionRequest(error)) return;if(isCurrent()){setAuditLog([]);setPartialErrors(current=>[...current,"سجل الإدارة"]);}}
  if(!isCurrent())return;
  try{const result=await api<PlatformMetrics>("/api/v1/admin/metrics");if(!isCurrent())return;setMetrics(result?.users&&result?.campaigns&&result?.reels&&result?.moderation&&result?.outbox?result:null);}catch (error) { if (isStaleSessionRequest(error)) return;if(isCurrent()){setMetrics(null);setPartialErrors(current=>[...current,"مؤشرات المنصة"]);}}
 }catch (cause) { if (isStaleSessionRequest(cause)) return;if(isCurrent())setError(cause instanceof Error?cause.message:"تعذر تحميل بيانات الإدارة");}
 finally{if(isCurrent())setBusy(false);}
}
async function signOut(){
 loadRequestRef.current+=1;
 await logout();
 setSession(null);setCases([]);setNotifications([]);setArtisanReviewQueue([]);setPendingReels([]);setReelReports([]);setPortfolioComments([]);
 setPublicationAudit([]);setPendingCampaigns([]);setManagedCampaigns([]);setUsers([]);setDeadLetters([]);setOutboxSummary(null);
 setCatalogCategories([]);setCatalogItems([]);setAuditLog([]);setMetrics(null);setQuery("");setCategoryNameAr("");setCategoryNameFr("");setCategorySlug("");setItemCategoryId("");setItemNameAr("");setItemNameFr("");setItemSlug("");setError("");setNotice("");
}
async function markNotificationRead(id:string){try{await api(`/api/v1/notifications/${id}/read`,{method:"PATCH"});setNotifications(rows=>rows.map(n=>n.id===id?{...n,read_at:Date.now()}:n));}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر تحديث الإشعار");}}
async function createAdminArtisan(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");try{await api("/api/v1/admin/artisans",{method:"POST",body:JSON.stringify({displayName:newArtisanName,bio:newArtisanBio||null,commune:newArtisanCommune,addressText:newArtisanAddress.trim()||null,yearsExperience:Number(newArtisanYears),...(newArtisanCategory&&newArtisanService.trim()?{initialOffering:{categoryId:newArtisanCategory,title:newArtisanService,description:newArtisanDescription||null,priceType:"quote"}}:{})})});setNewArtisanName("");setNewArtisanBio("");setNewArtisanCommune("");setNewArtisanAddress("");setNewArtisanYears("0");setNewArtisanService("");setNewArtisanDescription("");setNotice("تم إنشاء ملف الحرفي ومعرّفه الداخلي. الملف بانتظار الاعتماد.");await load();}catch(e){if(isStaleSessionRequest(e))return;setError(e instanceof Error?e.message:"تعذرت إضافة الحرفي");}finally{setBusy(false);}}
async function deleteAdminArtisan(id:string){if(!window.confirm("سيُخفى هذا الحرفي من الدليل مع الاحتفاظ بسجلات الطلبات والتقييمات. هل تريد المتابعة؟"))return;setBusy(true);setError("");try{await api("/api/v1/admin/artisans/"+id,{method:"DELETE"});setNotice("تمت إزالة الحرفي من الدليل.");await load();}catch(e){if(isStaleSessionRequest(e))return;setError(e instanceof Error?e.message:"تعذرت إزالة الحرفي");}finally{setBusy(false);}}
async function reviewArtisan(id:string,decision:"approve"|"reject"){setBusy(true);setError("");try{await api("/api/v1/admin/artisans/"+id+"/review",{method:"PATCH",body:JSON.stringify({decision,reason:decision==="reject"?artisanReviewReason.trim():undefined})});setArtisanReviewReason("");setNotice(decision==="approve"?"تم اعتماد الملف المهني وإظهاره في البحث.":"تم رفض الملف وتسجيل سبب الرفض.");await load();}catch(e){if(isStaleSessionRequest(e))return;setError(e instanceof Error?e.message:"تعذرت مراجعة ملف الحرفي");}finally{setBusy(false);}}
async function reviewReel(id:string,decision:"approve"|"reject"){setBusy(true);setError("");try{await api(`/api/v1/admin/reels/${id}/review`,{method:"PATCH",body:JSON.stringify({decision})});setNotice(decision==="approve"?"تم اعتماد المقطع ونشره.":"تم رفض المقطع.");await load();}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر مراجعة المقطع");}finally{setBusy(false);}}
async function reviewReelReport(id:string,status:"reviewing"|"resolved"|"dismissed"){setBusy(true);setError("");try{await api(`/api/v1/admin/reels/reports/${id}/review`,{method:"PATCH",body:JSON.stringify({status})});setNotice("تم تحديث بلاغ Reels وتسجيل الإجراء.");await load();}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر تحديث بلاغ Reels");}finally{setBusy(false);}}
async function reviewPortfolioComment(id:string,action:"hide"|"restore"|"delete"){setBusy(true);setError("");try{await api(`/api/v1/admin/artisan-portfolio/comments/${id}`,{method:"PATCH",body:JSON.stringify({action})});setNotice(action==="hide"?"تم إخفاء التعليق.":action==="restore"?"تمت استعادة التعليق.":"تم حذف التعليق المخالف.");await load();}catch(e){if(isStaleSessionRequest(e))return;setError(e instanceof Error?e.message:"تعذرت مراجعة التعليق");}finally{setBusy(false);}}
async function reviewCampaign(id:string,decision:"approve"|"reject"){setBusy(true);setError("");try{await api(`/api/v1/advertising/admin/campaigns/${id}/review`,{method:"PATCH",body:JSON.stringify({decision})});setNotice(decision==="approve"?"تم اعتماد الحملة الإعلانية.":"تم رفض الحملة الإعلانية.");await load();}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذرت مراجعة الحملة");}finally{setBusy(false);}}
async function createAdminCampaign(e:React.FormEvent<HTMLFormElement>){
 e.preventDefault();const formElement=e.currentTarget;const form=new FormData(formElement);setBusy(true);setError("");
 try{
  const startsAt=new Date(String(form.get("startsAt"))).getTime(),endsAt=new Date(String(form.get("endsAt"))).getTime();
  await api("/api/v1/advertising/admin/campaigns",{method:"POST",body:JSON.stringify({
   name:String(form.get("name")),objective:String(form.get("objective")),budgetMinor:Math.round(Number(form.get("budget"))*100),
   startsAt,endsAt,title:String(form.get("title")),assetId:String(form.get("assetId")),destinationUrl:String(form.get("destinationUrl"))
  })});
  formElement.reset();setNotice("تم إنشاء الإعلان واعتماده. لم يُنشر بعد؛ فعّله من قائمة الإعلانات.");await load();
 }catch(error){if(isStaleSessionRequest(error))return;setError(error instanceof Error?error.message:"تعذر إنشاء الإعلان");}
 finally{setBusy(false);}
}
async function updateCampaignSchedule(e:React.FormEvent<HTMLFormElement>,id:string){
 e.preventDefault();const form=new FormData(e.currentTarget);setBusy(true);setError("");
 try{await api("/api/v1/advertising/admin/campaigns/"+id+"/schedule",{method:"PATCH",body:JSON.stringify({
  startsAt:new Date(String(form.get("startsAt"))).getTime(),endsAt:new Date(String(form.get("endsAt"))).getTime()
 })});setNotice("تم تحديث موعد الإعلان.");await load();}
 catch(error){if(isStaleSessionRequest(error))return;setError(error instanceof Error?error.message:"تعذر تعديل الموعد");}
 finally{setBusy(false);}
}
async function setCampaignActivation(id:string,active:boolean){
 setBusy(true);setError("");
 try{await api("/api/v1/advertising/admin/campaigns/"+id+"/"+(active?"activate":"pause"),{method:"POST"});setNotice(active?"تم تفعيل الإعلان.":"تم إيقاف الإعلان.");await load();}
 catch(error){if(isStaleSessionRequest(error))return;setError(error instanceof Error?error.message:"تعذر تحديث حالة الإعلان");}
 finally{setBusy(false);}
}
async function deleteCampaign(id:string){
 if(!window.confirm("سيُحذف الإعلان وبيانات قياسه نهائياً. هل تريد المتابعة؟"))return;
 setBusy(true);setError("");
 try{await api("/api/v1/advertising/admin/campaigns/"+id,{method:"DELETE"});setNotice("تم حذف الإعلان.");await load();}
 catch(error){if(isStaleSessionRequest(error))return;setError(error instanceof Error?error.message:"تعذر حذف الإعلان");}
 finally{setBusy(false);}
}
async function setUserStatus(id:string,status:"active"|"suspended"){setBusy(true);setError("");try{await api(`/api/v1/admin/users/${id}/status`,{method:"PATCH",body:JSON.stringify({status})});setNotice(status==="suspended"?"تم تعليق الحساب.":"تمت إعادة تفعيل الحساب.");await load();}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر تحديث حالة الحساب");}finally{setBusy(false);}}
async function setUserRoles(id:string,roles:string[]){setBusy(true);setError("");try{await api(`/api/v1/admin/users/${id}/roles`,{method:"PATCH",body:JSON.stringify({roles})});setNotice("تم تحديث أدوار الحساب.");await load();}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر تحديث أدوار الحساب");}finally{setBusy(false);}}
async function replayDeadLetter(id:string){setBusy(true);setError("");try{await api(`/api/v1/admin/outbox/dead-letters/${id}/replay`,{method:"POST"});setNotice("أُعيد الحدث إلى قائمة المعالجة.");await load();}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذرت إعادة الحدث");}finally{setBusy(false);}}
async function createCategory(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");try{await api("/api/v1/catalog/categories",{method:"POST",body:JSON.stringify({nameAr:categoryNameAr,nameFr:categoryNameFr,slug:categorySlug})});setCategoryNameAr("");setCategoryNameFr("");setCategorySlug("");setNotice("تمت إضافة التصنيف.");await load();}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذرت إضافة التصنيف");}finally{setBusy(false);}}
async function toggleCatalogCategory(item:CatalogCategory){setBusy(true);setError("");try{await api(`/api/v1/catalog/categories/${item.id}`,{method:"PATCH",body:JSON.stringify({isActive:!item.isActive})});setNotice(item.isActive?"تم إيقاف التصنيف.":"تم تفعيل التصنيف.");await load();}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر تحديث التصنيف");}finally{setBusy(false);}}
async function toggleCatalogItem(item:CatalogItem){setBusy(true);setError("");try{await api(`/api/v1/catalog/items/${item.id}`,{method:"PATCH",body:JSON.stringify({isActive:!item.isActive})});setNotice(item.isActive?"تم إيقاف الخدمة.":"تم تفعيل الخدمة.");await load();}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر تحديث الخدمة");}finally{setBusy(false);}}
async function createCatalogItem(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");try{await api("/api/v1/catalog/items",{method:"POST",body:JSON.stringify({categoryId:itemCategoryId,nameAr:itemNameAr,nameFr:itemNameFr,slug:itemSlug})});setItemNameAr("");setItemNameFr("");setItemSlug("");setNotice("تمت إضافة عنصر الكتالوج.");await load();}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذرت إضافة العنصر");}finally{setBusy(false);}}
async function decide(id:string,status:"reviewing"|"resolved"|"dismissed"){setBusy(true);setError("");try{await api(`/api/v1/admin/moderation/${id}`,{method:"PATCH",body:JSON.stringify({status})});setNotice("تم تحديث حالة البلاغ وتسجيل الإجراء.");await load();}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر تحديث البلاغ");}finally{setBusy(false);}}
const visible=cases.filter(c=>{const statusMatch=filter==="all"||(filter==="open"&&(c.status==="pending"||c.status==="reviewing"))||c.status===filter;const term=query.trim().toLocaleLowerCase("ar");const textMatch=!term||[c.target_type,c.target_id,c.reporter_id,c.reason,c.status].some(v=>v.toLocaleLowerCase("ar").includes(term));return statusMatch&&textMatch;});const pendingCount=cases.filter(c=>c.status==="pending").length;const reviewingCount=cases.filter(c=>c.status==="reviewing").length;const resolvedCount=cases.filter(c=>c.status==="resolved").length;

  return {
    view,
    notifications,
    artisanReviewQueue,
    artisanReviewReason,
    session,
    cases,
    pendingReels,
    reelReports,
    portfolioComments,
    publicationAudit,
    pendingCampaigns,
    managedCampaigns,
    users,
    deadLetters,
    outboxSummary,
    catalogCategories,
    catalogItems,
    auditLog,
    metrics,
    newArtisanName,
    newArtisanBio,
    newArtisanCommune,
    newArtisanAddress,
    newArtisanYears,
    newArtisanCategory,
    newArtisanService,
    newArtisanDescription,
    categoryNameAr,
    categoryNameFr,
    categorySlug,
    itemCategoryId,
    itemNameAr,
    itemNameFr,
    itemSlug,
    filter,
    query,
    error,
    partialErrors,
    busy,
    notice,
    setArtisanReviewReason,
    setNewArtisanName,
    setNewArtisanBio,
    setNewArtisanCommune,
    setNewArtisanAddress,
    setNewArtisanYears,
    setNewArtisanCategory,
    setNewArtisanService,
    setNewArtisanDescription,
    setCategoryNameAr,
    setCategoryNameFr,
    setCategorySlug,
    setItemCategoryId,
    setItemNameAr,
    setItemNameFr,
    setItemSlug,
    setFilter,
    setQuery,
    loadRequestRef,
    load,
    signOut,
    markNotificationRead,
    createAdminArtisan,
    deleteAdminArtisan,
    reviewArtisan,
    reviewReel,
    reviewReelReport,
    reviewPortfolioComment,
    reviewCampaign,
    createAdminCampaign,
    updateCampaignSchedule,
    setCampaignActivation,
    deleteCampaign,
    setUserStatus,
    setUserRoles,
    replayDeadLetter,
    createCategory,
    toggleCatalogCategory,
    toggleCatalogItem,
    createCatalogItem,
    decide,
    go,
    vc,
    visible,
    pendingCount,
    reviewingCount,
    resolvedCount
  };
}

export type AdminDashboardState = ReturnType<typeof useAdminDashboard>;
