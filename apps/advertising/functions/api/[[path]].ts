interface PagesProxyContext { request: Request; }
const PRODUCTION_API = "https://amal-backend.wissal-algeria.workers.dev";
const STAGING_API = "https://amal-backend-staging.wissal-algeria.workers.dev";

/** Same-origin proxy keeps refresh cookies first-party on every AMAL Pages app. */
export async function onRequest({ request }: PagesProxyContext): Promise<Response> {
  const incoming = new URL(request.url);
  const upstream = new URL(incoming.pathname + incoming.search,
    incoming.hostname.startsWith("staging.") ? STAGING_API : PRODUCTION_API);
  const headers = new Headers(request.headers);
  headers.set("X-Forwarded-Host", incoming.host);
  headers.set("X-Forwarded-Proto", incoming.protocol.slice(0, -1));
  const proxied = new Request(upstream, {
    method: request.method,
    headers,
    body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
    redirect: "manual",
  });
  const response = await fetch(proxied);
  return new Response(response.body, response);
}
