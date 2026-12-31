interface PagesProxyContext { request: Request; }
const PRODUCTION_API = "https://amal-backend.wissal-algeria.workers.dev";
const STAGING_API = "https://amal-backend-staging.wissal-algeria.workers.dev";

/** Same-origin proxy keeps refresh cookies first-party on the unified AMAL origin. */
export async function onRequest({ request }: PagesProxyContext): Promise<Response> {
  const incoming = new URL(request.url);
  const upstream = new URL(incoming.pathname + incoming.search,
    incoming.hostname.startsWith("staging.") ? STAGING_API : PRODUCTION_API);
  const authPath = incoming.pathname.startsWith("/api/v1/accounts/");
  const response = await fetch(new Request(upstream, request));
  const headers = new Headers(response.headers);
  if (authPath) headers.set("Cache-Control", "no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
