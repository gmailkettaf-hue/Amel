import { api, getCoreAppUrl, safeHttpUrl } from "@amal/ui";

const environment = import.meta.env as ImportMetaEnv & {
  VITE_COMMUNITY_API_BASE_URL?: string;
};
const CORE_URL = getCoreAppUrl("core");
const DEFAULT_COMMUNITY_API = new URL(CORE_URL).hostname === "staging.amal-core.pages.dev"
  ? "https://amal-community-backend-staging.wissal-algeria.workers.dev"
  : "https://amal-community-backend.wissal-algeria.workers.dev";

export function safeCommunityApiUrl(value: string | undefined, development = import.meta.env.DEV): string | undefined {
  const safe = safeHttpUrl(value?.trim());
  if (!safe) return undefined;
  const url = new URL(safe);
  const knownWorker = url.protocol === "https:" && url.port === "" && (
    url.hostname === "amal-community-backend.wissal-algeria.workers.dev" ||
    url.hostname === "amal-community-backend-staging.wissal-algeria.workers.dev"
  );
  const localDevelopment = development && url.protocol === "http:" &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1");
  if ((!knownWorker && !localDevelopment) || url.pathname !== "/" || url.search || url.hash) {
    return undefined;
  }
  return url.toString().replace(/\/+$/, "");
}

const isUnifiedAmalOrigin = typeof window !== "undefined" &&
  /^(?:staging\\.)?amal-core\\.pages\\.dev$/.test(window.location.hostname);
const API = isUnifiedAmalOrigin
  ? ""
  : safeCommunityApiUrl(environment.VITE_COMMUNITY_API_BASE_URL, import.meta.env.DEV) ?? DEFAULT_COMMUNITY_API;

export type Post = {id:string;author_id:string;author_name:string;author_roles:string[];kind:string;body:string;media_urls:string[];created_at:number;like_count:number;comment_count:number;liked:boolean};
export type CommunityComment = {id:string;reply_to_id:string|null;author_id:string;author_name:string;body:string;created_at:number};
export type Notice = {id:string;type:string;post_id:string;comment_id:string|null;message:string;created_at:number;read_at:number|null};
export type Report = {id:string;post_id:string;reason:string;post_body:string;author_name:string;created_at:number};

export async function communityRequest<T>(path:string, token:string, init:RequestInit={}):Promise<T>{
  const headers=new Headers(init.headers);
  headers.set("Authorization",`Bearer ${token}`);
  return api<T>(API+path,{...init,headers});
}

export { CORE_URL };
