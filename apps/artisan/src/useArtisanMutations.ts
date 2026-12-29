import { api, isStaleSessionRequest } from "@amal/ui";
import type { Profile, RequestRow, PortfolioItem } from "./types";

type MutationState = {
  profile: Profile | null;
  displayName: string;
  bio: string;
  commune: string;
  years: string;
  categoryId: string;
  title: string;
  description: string;
  priceMin: string;
  priceMax: string;
  quoteAmount: Record<string,string>;
  quoteDays: Record<string,string>;
  quoteText: Record<string,string>;
  setBusy: (busy:boolean)=>void;
  setError: (message:string)=>void;
  setNotice: (message:string)=>void;
  setProfile: (profile:Profile|null)=>void;
  setTitle: (value:string)=>void;
  setDescription: (value:string)=>void;
  setPriceMin: (value:string)=>void;
  setPriceMax: (value:string)=>void;
  setRequests: (update:RequestRow[]|((current:RequestRow[])=>RequestRow[]))=>void;
  load: ()=>Promise<void>;
};

export function useArtisanMutations(state:MutationState) {
  const {
    profile,displayName,bio,commune,years,categoryId,title,description,priceMin,priceMax,
    quoteAmount,quoteDays,quoteText,setBusy,setError,setNotice,setProfile,setTitle,setDescription,
    setPriceMin,setPriceMax,setRequests,load,
  }=state;

  async function submitForReview(){setBusy(true);setError("");try{await api("/api/v1/artisans/me/submit",{method:"POST"});await load();setNotice("تمت إعادة إرسال الملف للمراجعة.");}catch(e){if(isStaleSessionRequest(e))return;setError(e instanceof Error?e.message:"تعذرت إعادة الإرسال");}finally{setBusy(false);}}
  async function save(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");try{await api("/api/v1/artisans/me",{method:"PATCH",body:JSON.stringify({displayName,bio,commune,yearsExperience:Number(years)})});await load();setNotice("تم حفظ الملف المهني.");}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر الحفظ");}finally{setBusy(false);}}
  async function toggleAvailability(){const current=profile!;const next=!current.isAvailable;setBusy(true);setError("");try{await api("/api/v1/artisans/me",{method:"PATCH",body:JSON.stringify({isAvailable:next})});setProfile({...current,isAvailable:next});setNotice(next?"أصبحت متاحاً لاستقبال الطلبات.":"تم إيقاف استقبال الطلبات مؤقتاً.");}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر تحديث حالة التوفر");}finally{setBusy(false);}}
  async function add(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");try{await api("/api/v1/artisans/me/offerings",{method:"POST",body:JSON.stringify({categoryId,title,description,priceMin:priceMin===""?null:Number(priceMin),priceMax:priceMax===""?null:Number(priceMax),priceType:priceMin!==""?"starting_at":"quote"})});setTitle("");setDescription("");setPriceMin("");setPriceMax("");await load();setNotice("تم نشر الخدمة.");}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر إضافة الخدمة");}finally{setBusy(false);}}
  async function remove(id:string){setBusy(true);setError("");try{await api(`/api/v1/artisans/me/offerings/${id}`,{method:"DELETE"});await load();setNotice("تم إلغاء نشر الخدمة.");}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر إلغاء النشر");}finally{setBusy(false);}}
  async function updateService(id:string,status:"in_progress"){setBusy(true);setError("");try{await api(`/api/v1/services/${id}/status`,{method:"PATCH",body:JSON.stringify({status})});setNotice("تم تحديث حالة الخدمة.");await load();}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر تحديث الخدمة");}finally{setBusy(false);}}
  async function updatePortfolioItem(item:PortfolioItem,patch:{position?:number;status?:"active"|"hidden"}){setBusy(true);setError("");try{await api(`/api/v1/artisans/me/portfolio/${item.id}`,{method:"PATCH",body:JSON.stringify(patch)});await load();setNotice("تم تحديث عنصر معرض الأعمال.");}catch(e){if(isStaleSessionRequest(e))return;setError(e instanceof Error?e.message:"تعذر تحديث عنصر المعرض");}finally{setBusy(false);}}
  async function deletePortfolioItem(item:PortfolioItem){setBusy(true);setError("");try{await api(`/api/v1/artisans/me/portfolio/${item.id}`,{method:"DELETE"});await load();setNotice("تم حذف العنصر من معرضك.");}catch(e){if(isStaleSessionRequest(e))return;setError(e instanceof Error?e.message:"تعذر حذف العنصر");}finally{setBusy(false);}}
  async function submitQuote(e:React.FormEvent,id:string){e.preventDefault();setBusy(true);setError("");try{await api("/api/v1/quotes",{method:"POST",body:JSON.stringify({requestId:id,amount:Number(quoteAmount[id]),description:quoteText[id]||undefined,estimatedDays:quoteDays[id]?Number(quoteDays[id]):undefined})});setNotice("تم إرسال عرض السعر.");setRequests(rows=>rows.filter(row=>row.id!==id));}catch (e) { if (isStaleSessionRequest(e)) return;setError(e instanceof Error?e.message:"تعذر إرسال العرض");}finally{setBusy(false);}}

  return {submitForReview,save,toggleAvailability,add,remove,updateService,updatePortfolioItem,deletePortfolioItem,submitQuote};
}
