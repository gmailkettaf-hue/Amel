import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import console from "node:console";
import { argv } from "node:process";
const apps = argv.includes("--unified-only")
  ? ["amal"]
  : ["core", "amal", "customer", "artisan", "reels", "community", "advertising", "admin"];
for (const app of apps) {
  const root = resolve("apps", app), dist = resolve(root, "dist");
  const manifestPath = resolve(dist, "manifest.webmanifest"), workerPath = resolve(dist, "sw.js");
  if (!existsSync(manifestPath) || !existsSync(workerPath)) throw new Error(app + ": missing built PWA manifest or service worker");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  if (manifest.start_url !== "/" || manifest.scope !== "/" || manifest.display !== "standalone" || !manifest.icons?.some(icon => icon.src === "/icons/amal.svg")) throw new Error(app + ": invalid PWA manifest");
  if (!existsSync(resolve(dist, "icons/amal.svg"))) throw new Error(app + ": missing install icon");
  const worker = readFileSync(workerPath, "utf8");
  if (!worker.includes("amal-" + app + "-shell-") || !worker.includes("cache.addAll") || !worker.includes("clients.claim") || !worker.includes("await self.skipWaiting()") || worker.indexOf("await cache.addAll") > worker.indexOf("await self.skipWaiting()") || !worker.includes('url.pathname.startsWith("/api/")')) throw new Error(app + ": unsafe service worker");
  if (!worker.includes("const refresh = fetch(request)") || !worker.includes("event.waitUntil(refresh.then") || !worker.includes('cache.match("/index.html")') || !worker.includes('cache.put("/index.html"')) throw new Error(app + ": navigation shell must be served from cache and refreshed in the background");
  const html = readFileSync(resolve(dist, "index.html"), "utf8");
  const registrationPath = resolve(dist, "pwa-register.js");
  if (!existsSync(registrationPath) || !html.includes('src="/pwa-register.js"')) throw new Error(app + ": registration loader missing from built HTML");
  const registration = readFileSync(registrationPath, "utf8");
  if (!registration.includes('serviceWorker.register("/sw.js"')) throw new Error(app + ": service worker registration missing from loader");
  if (!html.includes('rel="manifest"')) throw new Error(app + ": manifest link missing from built HTML");
  console.log("PASS PWA build:", app);
}
