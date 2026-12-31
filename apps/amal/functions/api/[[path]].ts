interface PagesProxyContext { request: Request; }
const PRODUCTION_API = "https://amal-backend.wissal-algeria.workers.dev";
const STAGING_API = "https://amal-backend-staging.wissal-algeria.workers.dev";
const PRODUCTION_COMMUNITY_API = "https://amal-community-backend.wissal-algeria.workers.dev";
const STAGING_COMMUNITY_API = "https://amal-community-backend-staging.wissal-algeria.workers.dev";

/** Same-origin proxy preserves first-party auth cookies and routes Community to its independent API. */
export async function onRequest({ request }: PagesProxyContext): Promise<Response> {
  const incoming = new URL(request.url);
  const isCommunityRoute = incoming.pathname.startsWith("/api/v1/community/");
  const isStaging = incoming.hostname.startsWith("staging.");
  const origin = isCommunityRoute
    ? (isStaging ? STAGING_COMMUNITY_API : PRODUCTION_COMMUNITY_API)
    : (isStaging ? STAGING_API : PRODUCTION_API);
  const upstream = new URL(incoming.pathname + incoming.search, origin);
  const response = await fetch(new Request(upstream, request));
  const headers = new Headers(response.headers);
  if (incoming.pathname.startsWith("/api/v1/accounts/")) headers.set("Cache-Control", "no-store");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
