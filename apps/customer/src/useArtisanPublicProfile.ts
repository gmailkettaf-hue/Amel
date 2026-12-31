import { useEffect, useRef, useState } from "react";
import { api, isStaleSessionRequest, restoreSession, type AmalSession } from "@amal/ui";
import type { Artisan, Offering, PortfolioItem, PortfolioComment } from "./artisanProfileTypes";

function reportOptionalProfileFailure(label: string, cause: unknown): void {
  console.warn(
    `AMAL artisan profile ${label} failed:`,
    cause instanceof Error ? cause.name : "UnknownError",
  );
}

export function useArtisanPublicProfile(artisanId:string) {
  const lifecycleRef=useRef(0);
  const mountedRef=useRef(false);
  const [artisan,setArtisan]=useState<Artisan|null>(null);
  const [offerings,setOfferings]=useState<Offering[]>([]);
  const [portfolio,setPortfolio]=useState<PortfolioItem[]>([]);
  const [likedItemIds,setLikedItemIds]=useState<string[]>([]);
  const [followersCount,setFollowersCount]=useState(0);
  const [isFollowing,setIsFollowing]=useState(false);
  const [comments,setComments]=useState<Record<string,PortfolioComment[]>>({});
  const [commentDrafts,setCommentDrafts]=useState<Record<string,string>>({});
  const [session,setSession]=useState<AmalSession|null>(null);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  useEffect(()=>{
    let active=true;
    mountedRef.current=true;
    const version=++lifecycleRef.current;
    setArtisan(null);setOfferings([]);setPortfolio([]);setLikedItemIds([]);setFollowersCount(0);setIsFollowing(false);setComments({});
    setLoading(true);setError("");
    void (async()=>{
      try {
        const currentSession=await restoreSession().catch(cause=>{
          if(active&&version===lifecycleRef.current&&!isStaleSessionRequest(cause)) {
            reportOptionalProfileFailure("session restoration",cause);
            setError(cause instanceof Error?cause.message:"تعذر استعادة جلسة الدخول.");
          }
          return null;
        });
        if(!active||version!==lifecycleRef.current)return;
        setSession(currentSession);
        const [profile,gallery,followers]=await Promise.all([
          api<{artisan:Artisan;offerings:Offering[]}>(`/api/v1/artisans/${encodeURIComponent(artisanId)}/profile`),
          api<{items:PortfolioItem[]}>(`/api/v1/artisans/${encodeURIComponent(artisanId)}/portfolio`).catch(cause=>{
            if(active&&version===lifecycleRef.current&&!isStaleSessionRequest(cause))reportOptionalProfileFailure("portfolio loading",cause);
            return {items:[]};
          }),
          api<{count:number}>(`/api/v1/reels/followers/artisan/${encodeURIComponent(artisanId)}/count`).catch(cause=>{
            if(active&&version===lifecycleRef.current&&!isStaleSessionRequest(cause))reportOptionalProfileFailure("follower count loading",cause);
            return {count:0};
          }),
        ]);
        if(!active||version!==lifecycleRef.current)return;
        setArtisan(profile.artisan);setOfferings(profile.offerings??[]);setPortfolio(gallery.items??[]);setFollowersCount(followers.count??0);
        if(currentSession) {
          try {
            const [likes,following]=await Promise.all([
              api<{itemIds:string[]}>("/api/v1/artisans/portfolio/likes/me"),
              api<{items:{publisher_type:string;publisher_id:string}[]}>("/api/v1/reels/following"),
            ]);
            if(active&&version===lifecycleRef.current) {
              setLikedItemIds(likes.itemIds??[]);
              setIsFollowing((following.items??[]).some(item=>item.publisher_type==="artisan"&&item.publisher_id===artisanId));
            }
          } catch(cause) {
            if(active&&version===lifecycleRef.current&&!isStaleSessionRequest(cause))setError(cause instanceof Error?cause.message:"تعذر تحميل إعجاباتك");
          }
        }
      } catch(cause) {
        if(active&&version===lifecycleRef.current&&!isStaleSessionRequest(cause))setError(cause instanceof Error?cause.message:"تعذر تحميل ملف الحرفي");
      } finally {if(active&&version===lifecycleRef.current)setLoading(false);}
    })();
    return()=>{active=false;mountedRef.current=false;lifecycleRef.current+=1;};
  },[artisanId]);

  async function loadComments(id:string) {
    if(!mountedRef.current)return;
    const version=lifecycleRef.current;
    try {
      const result=await api<{comments:PortfolioComment[]}>(`/api/v1/artisans/portfolio/${encodeURIComponent(id)}/comments`);
      if(mountedRef.current&&version===lifecycleRef.current)setComments(current=>({...current,[id]:result.comments??[]}));
    } catch(cause) {
      if(mountedRef.current&&version===lifecycleRef.current&&!isStaleSessionRequest(cause))setError(cause instanceof Error?cause.message:"تعذر تحميل التعليقات");
    }
  }

  async function toggleFollow() {
    if(!mountedRef.current)return;
    const version=lifecycleRef.current;
    if(!session){setNotice("سجّل الدخول أولاً لمتابعة الحرفي.");return;}
    if(!session.user.roles.includes("customer")){setNotice("المتابعة متاحة من حساب الزبون.");return;}
    setBusy(true);setError("");
    try {
      await api(`/api/v1/reels/follow/artisan/${encodeURIComponent(artisanId)}`,{method:isFollowing?"DELETE":"POST",...(!isFollowing?{body:"{}"}:{})});
      if(!mountedRef.current||version!==lifecycleRef.current)return;
      setIsFollowing(current=>!current);
      setFollowersCount(current=>Math.max(0,current+(isFollowing?-1:1)));
    } catch(cause) {
      if(mountedRef.current&&version===lifecycleRef.current&&!isStaleSessionRequest(cause))setError(cause instanceof Error?cause.message:"تعذرت متابعة الحرفي");
    } finally {if(mountedRef.current&&version===lifecycleRef.current)setBusy(false);}
  }

  async function toggleLike(item:PortfolioItem) {
    if(!mountedRef.current)return;
    const version=lifecycleRef.current;
    if(!session){setNotice("سجّل الدخول أولاً للإعجاب بالأعمال والتعليق عليها.");return;}
    setBusy(true);setError("");
    const wasLiked=likedItemIds.includes(item.id);
    try {
      const result=await api<{changed:boolean}>(`/api/v1/artisans/portfolio/${encodeURIComponent(item.id)}/like`,{method:wasLiked?"DELETE":"POST",...(wasLiked?{}:{body:"{}"})});
      if(!mountedRef.current||version!==lifecycleRef.current)return;
      if(result.changed) {
        setLikedItemIds(current=>wasLiked?current.filter(id=>id!==item.id):[...current,item.id]);
        setPortfolio(current=>current.map(entry=>entry.id===item.id?{...entry,like_count:Math.max(0,entry.like_count+(wasLiked?-1:1))}:entry));
      }
    } catch(cause) {
      if(mountedRef.current&&version===lifecycleRef.current&&!isStaleSessionRequest(cause))setError(cause instanceof Error?cause.message:"تعذر تحديث الإعجاب");
    } finally {if(mountedRef.current&&version===lifecycleRef.current)setBusy(false);}
  }

  async function addComment(item:PortfolioItem) {
    if(!mountedRef.current)return;
    const version=lifecycleRef.current;
    const body=(commentDrafts[item.id]??"").trim();
    if(!body)return;
    if(!session){setNotice("سجّل الدخول أولاً للتعليق على الأعمال.");return;}
    setBusy(true);setError("");
    try {
      await api(`/api/v1/artisans/portfolio/${encodeURIComponent(item.id)}/comments`,{method:"POST",body:JSON.stringify({body})});
      if(!mountedRef.current||version!==lifecycleRef.current)return;
      setCommentDrafts(current=>({...current,[item.id]:""}));
      setPortfolio(current=>current.map(entry=>entry.id===item.id?{...entry,comment_count:entry.comment_count+1}:entry));
      await loadComments(item.id);
    } catch(cause) {
      if(mountedRef.current&&version===lifecycleRef.current&&!isStaleSessionRequest(cause))setError(cause instanceof Error?cause.message:"تعذر نشر التعليق");
    } finally {if(mountedRef.current&&version===lifecycleRef.current)setBusy(false);}
  }

  async function deleteComment(item:PortfolioItem,commentId:string) {
    if(!mountedRef.current)return;
    const version=lifecycleRef.current;
    setBusy(true);setError("");
    try {
      await api(`/api/v1/artisans/portfolio/comments/${encodeURIComponent(commentId)}`,{method:"DELETE"});
      if(!mountedRef.current||version!==lifecycleRef.current)return;
      setPortfolio(current=>current.map(entry=>entry.id===item.id?{...entry,comment_count:Math.max(0,entry.comment_count-1)}:entry));
      await loadComments(item.id);
    } catch(cause) {
      if(mountedRef.current&&version===lifecycleRef.current&&!isStaleSessionRequest(cause))setError(cause instanceof Error?cause.message:"تعذر حذف التعليق");
    } finally {if(mountedRef.current&&version===lifecycleRef.current)setBusy(false);}
  }

  async function contact() {
    if(!mountedRef.current)return;
    const version=lifecycleRef.current;
    setBusy(true);setError("");setNotice("");
    try {
      const currentSession=session??await restoreSession();
      if(!mountedRef.current||version!==lifecycleRef.current)return;
      if(!currentSession){setNotice("سجّل الدخول أولاً للتواصل مع الحرفي.");return;}
      if(!currentSession.user.roles.includes("customer")){setNotice("يجب استخدام حساب زبون لبدء المحادثة.");return;}
      await api<{id:string}>("/api/v1/conversations/direct",{method:"POST",body:JSON.stringify({artisanId})});
      if(!mountedRef.current||version!==lifecycleRef.current)return;
      setNotice("تم إنشاء المحادثة. افتح الرسائل من الصفحة الرئيسية لمتابعة التواصل.");
    } catch(cause) {
      if(mountedRef.current&&version===lifecycleRef.current&&!isStaleSessionRequest(cause))setError(cause instanceof Error?cause.message:"تعذر بدء المحادثة");
    } finally {if(mountedRef.current&&version===lifecycleRef.current)setBusy(false);}
  }

  return {
    artisan,offerings,portfolio,likedItemIds,followersCount,isFollowing,comments,commentDrafts,session,loading,busy,error,notice,
    setCommentDrafts,loadComments,toggleFollow,toggleLike,addComment,deleteComment,contact,
  };
}
