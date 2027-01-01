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
      return html.replace("</body>", `<script src="/pwa-register.js" defer></script></body>`);
    },
    generateBundle(_options, bundle) {
      const outputs = Object.keys(bundle).filter(name => !name.endsWith(".map") && name !== "sw.js");
      precache = [...new Set(["/", "/index.html", "/manifest.webmanifest", "/icons/amal.svg", "/pwa-register.js", ...outputs.map(name => "/" + name)])];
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
  await self.skipWaiting();
})()));
self.addEventListener("activate", event => event.waitUntil((async () => {
  const names = (await caches.keys()).filter(name => name.startsWith(CACHE_PREFIX)).sort().reverse();
  await Promise.all(names.slice(2).map(name => caches.delete(name)));
  await self.clients.claim();
})()));
function reportBackgroundFailure(label, error) {
  const errorName = error instanceof Error ? error.name : "UnknownError";
  console.error("AMAL PWA background task failed:", label, errorName);
}
self.addEventListener("fetch", event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname === "/api" || url.pathname.startsWith("/api/")) return;
  // Standalone legal documents must be served directly, never replaced by the SPA shell.
  if (request.mode === "navigate" && url.pathname.endsWith(".html") && url.pathname !== "/index.html") return;
  if (request.mode === "navigate") {
    const refresh = fetch(request).then(async response => {
      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put("/index.html", response.clone());
      }
      return response;
    }).catch(error => {
      reportBackgroundFailure("navigation-refresh", error);
      throw error;
    });
    // Keep the refresh alive after returning the cached shell to the page.
    event.waitUntil(refresh.then(() => undefined).catch(error => {
      reportBackgroundFailure("navigation-refresh-lifecycle", error);
    }));
    event.respondWith(caches.open(CACHE_NAME)
      .then(cache => cache.match("/index.html"))
      .then(cached => cached || refresh)
      .catch(error => {
        reportBackgroundFailure("navigation-cache-read", error);
        return refresh.catch(() => Response.error());
      }));
    return;
  }
  if (PRECACHE.includes(url.pathname) || url.pathname.startsWith("/assets/")) event.respondWith(caches.open(CACHE_NAME).then(cache => cache.match(url.pathname)).then(cached => cached || fetch(request)));
});`;
      await mkdir(outDir, { recursive: true });
      const registration = `if ("serviceWorker" in navigator) {
  const reportUpdateFailure = error => console.error("AMAL PWA update check failed:", error instanceof Error ? error.name : "UnknownError");
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then(registration => {
      const checkForUpdate = () => { void registration.update().catch(reportUpdateFailure); };
      checkForUpdate();
      window.addEventListener("focus", checkForUpdate, { passive: true });
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") checkForUpdate();
      }, { passive: true });
    }).catch(error => console.error("AMAL PWA registration failed:", error instanceof Error ? error.name : "UnknownError"));
  });
}`;
      await writeFile(resolve(outDir, "pwa-register.js"), registration, "utf8");
      await writeFile(resolve(outDir, "sw.js"), source, "utf8");
    }
  };
}
