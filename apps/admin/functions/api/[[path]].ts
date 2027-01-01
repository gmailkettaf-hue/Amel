interface PagesProxyContext { request: Request; }
const PRODUCTION_API = "https://amal-backend.wissal-algeria.workers.dev";
const STAGING_API = "https://amal-backend-staging.wissal-algeria.workers.dev";
const API_ORIGINS: Record<string, string> = {
  "amal-core.pages.dev": PRODUCTION_API,
  "staging.amal-core.pages.dev": STAGING_API,
};

/** Unknown Pages previews fail closed; only canonical Production and Staging hosts proxy API traffic. */
export async function onRequest({ request }: PagesProxyContext): Promise<Response> {
  const incoming = new URL(request.url);
  const origin = API_ORIGINS[incoming.hostname];
  if (!origin) {
    return new Response("API proxy disabled for this hostname.", {
      status: 421,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const upstream = new URL(incoming.pathname + incoming.search, origin);
  const response = await fetch(new Request(upstream, request));
  const headers = new Headers(response.headers);
  if (incoming.pathname.startsWith("/api/v1/accounts/")) headers.set("Cache-Control", "no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
