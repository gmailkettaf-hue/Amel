/* global self, caches, URL, fetch, Response */
const CACHE_PREFIX = "amal-advertising-shell-", CACHE_NAME = CACHE_PREFIX + "v2";
const PRECACHE = ["/", "/index.html", "/manifest.webmanifest", "/icons/amal.svg"];
self.addEventListener("install", event => event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE))));
self.addEventListener("activate", event => event.waitUntil((async () => { const names=(await caches.keys()).filter(name=>name.startsWith(CACHE_PREFIX)).sort().reverse(); await Promise.all(names.slice(2).map(name=>caches.delete(name))); await self.clients.claim(); })()));
self.addEventListener("fetch", event => {
 const request=event.request,url=new URL(request.url);
 if(request.method!=="GET"||url.origin!==self.location.origin||url.pathname==="/api"||url.pathname.startsWith("/api/"))return;
 if(request.mode==="navigate"){event.respondWith(fetch(request).then(response=>response.ok?response:caches.open(CACHE_NAME).then(cache=>cache.match("/index.html")).then(cached=>cached||response)).catch(()=>caches.open(CACHE_NAME).then(cache=>cache.match("/index.html")).then(cached=>cached||Response.error())));return;}
 if(PRECACHE.includes(url.pathname)||url.pathname.startsWith("/assets/"))event.respondWith((async()=>{const cache=await caches.open(CACHE_NAME);const cached=await cache.match(request);if(cached)return cached;const response=await fetch(request);if(response.ok&&response.type==="basic")await cache.put(request,response.clone());return response;})().catch(()=>Response.error()));
});
