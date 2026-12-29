import { useState } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";

type Actions={setBusy:(busy:boolean)=>void;setError:(message:string)=>void};

export function useCustomerFavorites({setBusy,setError}:Actions) {
  const [favoriteArtisanIds,setFavoriteArtisanIds]=useState<string[]>([]);
  async function loadFavorites() {
    try {
      const result=await api<{favorites:Array<{artisan_id:string}>}>("/api/v1/customers/me/favorites");
      setFavoriteArtisanIds((result.favorites??[]).map(item=>item.artisan_id));
    } catch(cause) {
      if(!isStaleSessionRequest(cause))setError(cause instanceof Error?cause.message:"تعذر تحميل المفضّلة");
    }
  }
  async function toggleFavorite(artisanId:string) {
    setBusy(true);setError("");
    try {
      const method=favoriteArtisanIds.includes(artisanId)?"DELETE":"POST";
      await api("/api/v1/customers/me/favorites/"+artisanId,{method,body:method==="POST"?"{}":undefined});
      await loadFavorites();
    } catch(cause) {
      if(!isStaleSessionRequest(cause))setError(cause instanceof Error?cause.message:"تعذر تحديث المفضّلة");
    } finally {setBusy(false);}
  }
  function clearFavorites(){setFavoriteArtisanIds([]);}
  return {favoriteArtisanIds,setFavoriteArtisanIds,loadFavorites,toggleFavorite,clearFavorites};
}
