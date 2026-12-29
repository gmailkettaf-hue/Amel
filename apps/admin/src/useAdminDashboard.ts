import { useEffect, useRef, useState } from "react";
import { api, isStaleSessionRequest, logout, restoreSession, type AmalSession } from "@amal/ui";
import type { Notification, Case, AdminUser, DeadLetter, OutboxSummary, AuditLog, PlatformMetrics } from "./types";
import { useAdminCatalog } from "./useAdminCatalog";
import { useAdminModeration } from "./useAdminModeration";
import { useAdminArtisanManagement } from "./useAdminArtisanManagement";
import { useAdminContentModeration } from "./useAdminContentModeration";
import { useAdminAccounts } from "./useAdminAccounts";
import { useAdminAdvertising } from "./useAdminAdvertising";

/** Owns the admin dashboard state and its server-side actions. */
export function useAdminDashboard() {

const [view,setView]=useState<"overview"|"moderation"|"people"|"catalog"|"ops">("overview");
const go=(next:typeof view)=>{setView(next);window.scrollTo({top:0,behavior:"smooth"});};
const vc=(v:typeof view)=>view===v?"":" app-view-hidden";const loadRequestRef=useRef(0);const [notifications,setNotifications]=useState<Notification[]>([]),[session,setSession]=useState<AmalSession|null>(null),[error,setError]=useState(""),[partialErrors,setPartialErrors]=useState<string[]>([]),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
const catalog=useAdminCatalog({setBusy,setError,setNotice,reload:load});
const moderation=useAdminModeration({setBusy,setError,setNotice,reload:load});
const artisans=useAdminArtisanManagement({setBusy,setError,setNotice,reload:load});
const contentModeration=useAdminContentModeration({setBusy,setError,setNotice,reload:load});
const accounts=useAdminAccounts({setBusy,setError,setNotice,reload:load});
const { setUsers, setDeadLetters, setOutboxSummary, setAuditLog, setMetrics } = accounts;
const advertising=useAdminAdvertising({setBusy,setError,setNotice,reload:load});
useEffect(()=>{void restoreSession().then(async s=>{if(!s)return;if(s.user.roles.some(r=>r==="admin"||r==="super_admin")){setSession(s);void load();}else{await logout();}}).catch(()=>{});},[]);
async function load(){
 const requestId=++loadRequestRef.current;
 const isCurrent=()=>requestId===loadRequestRef.current;
 setBusy(true);setError("");setPartialErrors([]);
 try{
  const [moderationResult,notificationResult]=await Promise.all([
   api<{cases:Case[]}>("/api/v1/admin/moderation"),
   api<{notifications:Notification[]}>("/api/v1/notifications")
  ]);
  if(!isCurrent())return;
  moderation.setCases(moderationResult.cases??[]);setNotifications(notificationResult.notifications??[]);
  await artisans.loadAdminArtisans(isCurrent,label=>setPartialErrors(current=>[...current,label]));
  if(!await contentModeration.loadContentModeration(isCurrent,label=>setPartialErrors(current=>[...current,label])))return;
  if(!await advertising.loadAdminCampaigns(isCurrent,label=>setPartialErrors(current=>[...current,label])))return;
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
  await catalog.loadCatalog(isCurrent,label=>setPartialErrors(current=>[...current,label]));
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
 setSession(null);moderation.clearModerationState();setNotifications([]);artisans.clearArtisanState();contentModeration.clearContentModerationState();
 advertising.clearAdvertisingState();accounts.clearAccountState();
 catalog.clearCatalogState();setError("");setNotice("");
}
async function markNotificationRead(id:string){try{await api(`/api/v1/notifications/${id}/read`,{method:"PATCH"});setNotifications(rows=>rows.map(n=>n.id===id?{...n,read_at:Date.now()}:n));}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر تحديث الإشعار");}}








  return {
    ...catalog,
    ...moderation,
    ...artisans,
    ...contentModeration,
    ...accounts,
    ...advertising,
    view,
    notifications,
    session,


    error,
    partialErrors,
    busy,
    notice,
    loadRequestRef,
    load,
    signOut,
    markNotificationRead,


    go,
    vc,
  };
}

export type AdminDashboardState = ReturnType<typeof useAdminDashboard>;
