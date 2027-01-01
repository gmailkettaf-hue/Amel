interface PagesProxyContext { request: Request; }
const PRODUCTION_API = "https://amal-backend.wissal-algeria.workers.dev";
const STAGING_API = "https://amal-backend-staging.wissal-algeria.workers.dev";
const PRODUCTION_COMMUNITY_API = "https://amal-community-backend.wissal-algeria.workers.dev";
const STAGING_COMMUNITY_API = "https://amal-community-backend-staging.wissal-algeria.workers.dev";
const API_ORIGINS: Record<string, { api: string; community: string }> = {
  "amal-core.pages.dev": { api: PRODUCTION_API, community: PRODUCTION_COMMUNITY_API },
  "staging.amal-core.pages.dev": { api: STAGING_API, community: STAGING_COMMUNITY_API },
};

/** Unknown Pages previews fail closed; Community and main APIs stay environment-isolated. */
export async function onRequest({ request }: PagesProxyContext): Promise<Response> {
  const incoming = new URL(request.url);
  const targets = API_ORIGINS[incoming.hostname];
  if (!targets) {
    return new Response("API proxy disabled for this hostname.", {
      status: 421,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const isCommunityRoute = incoming.pathname.startsWith("/api/v1/community/");
  const origin = isCommunityRoute ? targets.community : targets.api;
  const upstream = new URL(incoming.pathname + incoming.search, origin);
  const response = await fetch(new Request(upstream, request));
  const headers = new Headers(response.headers);
  if (incoming.pathname.startsWith("/api/v1/accounts/")) headers.set("Cache-Control", "no-store");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
