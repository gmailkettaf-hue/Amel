import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import process from "node:process";
export function amalPwaPlugin({ appId }) {
  let outDir, precache = [];
  return {
    name: "amal-safe-pwa-updates",
    apply: "build",
    configResolved(config) { outDir = resolve(config.root, config.build.outDir); },
    transformIndexHtml(html) {
      const registration = `<script>if ("serviceWorker" in navigator) { window.addEventListener("load", () => { void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(error => console.error("AMAL PWA registration failed:", error)); }); }</script>`;
      return html.replace("</body>", registration + "</body>");
    },
    generateBundle(_options, bundle) {
      const outputs = Object.keys(bundle).filter(name => !name.endsWith(".map") && name !== "sw.js");
      precache = [...new Set(["/", "/index.html", "/manifest.webmanifest", "/icons/amal.svg", ...outputs.map(name => "/" + name)])];
    },
    async closeBundle() {
      const digest = createHash("sha256").update(precache.join("|")).digest("hex").slice(0, 10);
      const run = String(process.env.GITHUB_RUN_NUMBER || Date.now()).padStart(12, "0");
      const buildId = run + "-" + (process.env.GITHUB_SHA || digest).slice(0, 12);
      const prefix = "amal-" + appId + "-shell-", cacheName = prefix + buildId;
      const source = `const CACHE_PREFIX = ${JSON.stringify(prefix)};
const CACHE_NAME = ${JSON.stringify(cacheName)};
const PRECACHE = ${JSON.stringify(precache)};
self.addEventListener("install", event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll(PRECACHE.map(path => new Request(path, { cache: "reload" })));
})()));
self.addEventListener("activate", event => event.waitUntil((async () => {
  const names = (await caches.keys()).filter(name => name.startsWith(CACHE_PREFIX)).sort().reverse();
  await Promise.all(names.slice(2).map(name => caches.delete(name)));
  await self.clients.claim();
})()));
self.addEventListener("fetch", event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname === "/api" || url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(response => response.ok ? response : caches.open(CACHE_NAME).then(cache => cache.match("/index.html")).then(cached => cached || response)).catch(() => caches.open(CACHE_NAME).then(cache => cache.match("/index.html")).then(cached => cached || Response.error())));
    return;
  }
  if (PRECACHE.includes(url.pathname) || url.pathname.startsWith("/assets/")) event.respondWith(caches.open(CACHE_NAME).then(cache => cache.match(url.pathname)).then(cached => cached || fetch(request)));
});`;
      await mkdir(outDir, { recursive: true });
      await writeFile(resolve(outDir, "sw.js"), source, "utf8");
    }
  };
}
