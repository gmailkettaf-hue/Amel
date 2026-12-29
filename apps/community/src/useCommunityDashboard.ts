import { useCallback, useEffect, useState } from "react";
import { isStaleSessionRequest, restoreSession, type AmalSession } from "@amal/ui";
import { CORE_URL, communityRequest as request, type CommunityComment, type Notice, type Post, type Report } from "./communityApi";

export function useCommunityDashboard() {
  const [session,setSession]=useState<AmalSession|null>(null);
  const [loading,setLoading]=useState(true);
  const [posts,setPosts]=useState<Post[]>([]);
  const [body,setBody]=useState("");
  const [kind,setKind]=useState("post");
  const [media,setMedia]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [cursor,setCursor]=useState<string|null>(null);
  const [activeComments,setActiveComments]=useState<string|null>(null);
  const [comments,setComments]=useState<CommunityComment[]>([]);
  const [replyTo,setReplyTo]=useState<CommunityComment|null>(null);
  const [notifications,setNotifications]=useState<Notice[]>([]);
  const [unread,setUnread]=useState(0);
  const [reports,setReports]=useState<Report[]>([]);
  const [commentBody,setCommentBody]=useState("");
  const [reporting,setReporting]=useState<string|null>(null);
  const [reportReason,setReportReason]=useState("محتوى غير مناسب");
  const [filter,setFilter]=useState("all");
  const signIn=()=>{const target=window.location.href;window.location.assign(CORE_URL+"?returnTo="+encodeURIComponent(target));};

  const load=useCallback(async(current:AmalSession,reset=true)=>{
    setError("");
    try {
      const query=new URLSearchParams({limit:"15",...(reset?{}:cursor?{cursor}:{}),...(filter!=="all"?{kind:filter}:{})});
      const result=await request<{items:Post[];nextCursor:string|null}>("/api/v1/community/feed?"+query,current.accessToken);
      setPosts(old=>reset?result.items:[...old,...result.items]);
      setCursor(result.nextCursor);
    } catch(cause) {
      if(isStaleSessionRequest(cause))return;
      setError(cause instanceof Error?cause.message:"تعذر تحميل المنشورات");
    }
  },[cursor,filter]);

  useEffect(()=>{
    let live=true;
    restoreSession().then(current=>{
      if(!live)return;
      if(!current){signIn();return;}
      setSession(current);
    }).catch(()=>{
      if(live)setError("انتهت الجلسة. أعد تسجيل الدخول من بوابة أمال.");
    }).finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;};
  },[]);

  useEffect(()=>{
    if(session){
      void load(session,true);
      void loadNotifications(session);
      if(session.user.roles?.some(role=>["admin","super_admin"].includes(role)))void loadReports(session);
    }
  },[session,filter]);

  async function loadNotifications(current:AmalSession) {
    try {
      const result=await request<{items:Notice[];unread:number}>("/api/v1/community/notifications",current.accessToken);
      setNotifications(result.items);setUnread(result.unread);
    } catch {/* Notifications must not block the feed. */}
  }

  async function loadReports(current:AmalSession) {
    try {
      const result=await request<{items:Report[]}>("/api/v1/community/admin/reports",current.accessToken);
      setReports(result.items);
    } catch {/* Non-admin sessions are rejected by the server. */}
  }

  async function markNotice(notice:Notice) {
    if(!session)return;
    try {
      await request(`/api/v1/community/notifications/${notice.id}/read`,session.accessToken,{method:"PATCH"});
      setNotifications(items=>items.map(item=>item.id===notice.id?{...item,read_at:Date.now()}:item));
      setUnread(value=>Math.max(0,value-1));
    } catch(cause) {
      if(isStaleSessionRequest(cause))return;
      setError(cause instanceof Error?cause.message:"تعذر تحديث الإشعار");
    }
  }

  async function readAll() {
    if(!session)return;
    try {
      await request("/api/v1/community/notifications/read-all",session.accessToken,{method:"POST"});
      setNotifications(items=>items.map(item=>({...item,read_at:Date.now()})));
      setUnread(0);
    } catch(cause) {
      if(isStaleSessionRequest(cause))return;
      setError(cause instanceof Error?cause.message:"تعذر تحديث الإشعارات");
    }
  }

  async function moderateReport(id:string,status:"resolved"|"dismissed",postId?:string) {
    if(!session)return;
    try {
      if(postId&&status==="resolved")await request(`/api/v1/community/admin/posts/${postId}`,session.accessToken,{method:"PATCH",body:JSON.stringify({status:"hidden"})});
      await request(`/api/v1/community/admin/reports/${id}`,session.accessToken,{method:"PATCH",body:JSON.stringify({status})});
      setReports(items=>items.filter(item=>item.id!==id));
      if(postId&&status==="resolved")setPosts(items=>items.filter(item=>item.id!==postId));
    } catch(cause) {
      if(isStaleSessionRequest(cause))return;
      setError(cause instanceof Error?cause.message:"تعذر تنفيذ إجراء الإشراف");
    }
  }

  async function publish(event:React.FormEvent) {
    event.preventDefault();
    if(!session||!body.trim())return;
    setBusy(true);setError("");
    try {
      const urls=media.split("\n").map(value=>value.trim()).filter(Boolean);
      await request("/api/v1/community/posts",session.accessToken,{method:"POST",body:JSON.stringify({body:body.trim(),kind,mediaUrls:urls})});
      setBody("");setMedia("");await load(session,true);
    } catch(cause) {
      if(isStaleSessionRequest(cause))return;
      setError(cause instanceof Error?cause.message:"تعذر نشر المنشور");
    } finally {setBusy(false);}
  }

  async function like(post:Post) {
    if(!session)return;
    try {
      const result=await request<{liked:boolean;likeCount:number}>(`/api/v1/community/posts/${post.id}/like`,session.accessToken,{method:"POST"});
      setPosts(items=>items.map(item=>item.id===post.id?{...item,liked:result.liked,like_count:result.likeCount}:item));
    } catch(cause) {
      if(isStaleSessionRequest(cause))return;
      setError(cause instanceof Error?cause.message:"تعذر تسجيل التفاعل");
    }
  }

  async function loadComments(postId:string) {
    if(!session)return;
    try {
      const result=await request<{items:CommunityComment[]}>(`/api/v1/community/posts/${postId}/comments`,session.accessToken);
      setComments(result.items);
    } catch(cause) {
      if(isStaleSessionRequest(cause))return;
      setError(cause instanceof Error?cause.message:"تعذر تحميل التعليقات");
    }
  }

  async function showComments(postId:string) {
    if(activeComments===postId){setActiveComments(null);return;}
    setActiveComments(postId);await loadComments(postId);
  }

  async function addComment(event:React.FormEvent) {
    event.preventDefault();
    if(!session||!activeComments||!commentBody.trim())return;
    try {
      await request(`/api/v1/community/posts/${activeComments}/comments`,session.accessToken,{method:"POST",body:JSON.stringify({body:commentBody.trim(),...(replyTo?{replyToId:replyTo.id}:{})})});
      setCommentBody("");setReplyTo(null);
      await loadComments(activeComments);await load(session,true);await loadNotifications(session);
    } catch(cause) {
      if(isStaleSessionRequest(cause))return;
      setError(cause instanceof Error?cause.message:"تعذر إضافة التعليق");
    }
  }

  async function report(event:React.FormEvent) {
    event.preventDefault();
    if(!session||!reporting)return;
    try {
      await request(`/api/v1/community/posts/${reporting}/reports`,session.accessToken,{method:"POST",body:JSON.stringify({reason:reportReason})});
      setReporting(null);
    } catch(cause) {
      if(isStaleSessionRequest(cause))return;
      setError(cause instanceof Error?cause.message:"تعذر إرسال البلاغ");
    }
  }

  return {
    session,loading,posts,body,kind,media,busy,error,cursor,activeComments,comments,replyTo,notifications,unread,reports,
    commentBody,reporting,reportReason,filter,signIn,setBody,setKind,setMedia,setActiveComments,setReplyTo,setCommentBody,
    setReporting,setReportReason,setFilter,load,markNotice,readAll,moderateReport,publish,like,showComments,addComment,report,
  };
}
