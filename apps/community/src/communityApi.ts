const CORE_URL = ((import.meta.env as ImportMetaEnv & { VITE_CORE_APP_URL?: string }).VITE_CORE_APP_URL?.trim()) || (import.meta.env.DEV ? `${window.location.protocol}//${window.location.host}/` : "https://amal-core.pages.dev/");
const API = ((import.meta.env as ImportMetaEnv & { VITE_COMMUNITY_API_BASE_URL?: string }).VITE_COMMUNITY_API_BASE_URL || "https://amal-community-backend.wissal-algeria.workers.dev").replace(/\/+$/, "");

export type Post = {id:string;author_id:string;author_name:string;author_roles:string[];kind:string;body:string;media_urls:string[];created_at:number;like_count:number;comment_count:number;liked:boolean};
export type CommunityComment = {id:string;reply_to_id:string|null;author_id:string;author_name:string;body:string;created_at:number};
export type Notice = {id:string;type:string;post_id:string;comment_id:string|null;message:string;created_at:number;read_at:number|null};
export type Report = {id:string;post_id:string;reason:string;post_body:string;author_name:string;created_at:number};

export async function communityRequest<T>(path:string, token:string, init:RequestInit={}):Promise<T>{
  const headers=new Headers(init.headers);
  headers.set("Authorization",`Bearer ${token}`);
  return fetch(API+path,{...init,headers}).then(async response=>{
    if(!response.ok) {
      const payload=await response.json().catch(()=>null) as {error?:string;message?:string}|null;
      throw new Error(payload?.error??payload?.message??`HTTP ${response.status}`);
    }
    return response.json() as Promise<T>;
  });
}

export { CORE_URL };
