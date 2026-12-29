import { useRef, useState, type FormEvent } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";
import type { Artisan } from "./types";

type Actions={setBusy:(busy:boolean)=>void;setError:(message:string)=>void};

export function useCustomerSearch({setBusy,setError}:Actions) {
  const searchRequestRef=useRef(0);
  const [items,setItems]=useState<Artisan[]>([]);
  const [query,setQuery]=useState("");
  const [commune,setCommune]=useState("");
  const [searchCategoryId,setSearchCategoryId]=useState("");
  const [directoryCategoryId,setDirectoryCategoryId]=useState("");
  const [hasSearched,setHasSearched]=useState(false);

  async function search(event?:FormEvent) {
    event?.preventDefault();
    const requestId=++searchRequestRef.current;
    setBusy(true);setError("");
    try {
      const params=new URLSearchParams();
      if(query.trim().length>=2)params.set("q",query.trim());
      if(commune.trim())params.set("commune",commune.trim());
      if(searchCategoryId)params.set("categoryId",searchCategoryId);
      params.set("limit","30");
      const result=await api<{artisans:Artisan[]}>(`/api/v1/artisans?${params}`);
      if(requestId===searchRequestRef.current){setItems(result.artisans);setHasSearched(true);}
    } catch(cause) {
      if(isStaleSessionRequest(cause))return;
      if(requestId===searchRequestRef.current)setError(cause instanceof Error?cause.message:"تعذر البحث");
    } finally {if(requestId===searchRequestRef.current)setBusy(false);}
  }

  async function searchByCategory(id:string) {
    setSearchCategoryId(id);
    const requestId=++searchRequestRef.current;
    setBusy(true);setError("");
    try {
      const params=new URLSearchParams();
      if(query.trim().length>=2)params.set("q",query.trim());
      if(commune.trim())params.set("commune",commune.trim());
      if(id)params.set("categoryId",id);
      params.set("limit","30");
      const result=await api<{artisans:Artisan[]}>(`/api/v1/artisans?${params}`);
      if(requestId===searchRequestRef.current){setItems(result.artisans);setHasSearched(true);}
    } catch(cause) {
      if(isStaleSessionRequest(cause))return;
      if(requestId===searchRequestRef.current)setError(cause instanceof Error?cause.message:"تعذر تحميل التخصص");
    } finally {if(requestId===searchRequestRef.current)setBusy(false);}
  }

  function invalidateSearch(){searchRequestRef.current+=1;}

  return {items,setItems,query,setQuery,commune,setCommune,searchCategoryId,setSearchCategoryId,directoryCategoryId,setDirectoryCategoryId,hasSearched,setHasSearched,search,searchByCategory,invalidateSearch};
}
