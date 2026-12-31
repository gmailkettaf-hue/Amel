import { safeHttpUrl } from "./safe-url";

export const socialEnv = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {};

export function safeCoreAppUrl(value: string | null | undefined, development: boolean): string | undefined {
  const safe = safeHttpUrl(value);
  if (!safe) return undefined;
  const url = new URL(safe);
  const canonicalHost = url.protocol === "https:" && url.port === "" &&
    (url.hostname === "amal-core.pages.dev" || url.hostname === "staging.amal-core.pages.dev");
  const localDevelopmentHost = development && url.protocol === "http:" &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1");
  if ((!canonicalHost && !localDevelopmentHost) || url.pathname !== "/" || url.search || url.hash) {
    return undefined;
  }
  return url.toString();
}

export function getCoreAppUrl(developmentTarget: "current-origin" | "core" = "current-origin"): string {
  const environment = (import.meta as ImportMeta & { env?: { VITE_CORE_APP_URL?: string; DEV?: boolean } }).env ?? {};
  const configured = safeCoreAppUrl(environment.VITE_CORE_APP_URL?.trim(), environment.DEV === true);
  if (configured) return configured;
  if (environment.DEV && developmentTarget === "core") return "http://localhost:5173/";
  if (environment.DEV && typeof window !== "undefined") return `${window.location.protocol}//${window.location.host}/`;
  return "https://amal-core.pages.dev/";
}
const isDevelopment = (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV === true;
export const CORE_APP_URL = safeCoreAppUrl(socialEnv.VITE_CORE_APP_URL?.trim(), isDevelopment) ||
  (isDevelopment ? "http://localhost:5173/" : "https://amal-core.pages.dev/");
export function isCoreAuthHost(): boolean {
  if (typeof window === "undefined") return false;
  try { return window.location.origin === new URL(CORE_APP_URL).origin; } catch { return false; }
}
export function redirectToCoreAuth(): void {
  if (typeof window === "undefined") return;
  const safeDestination = safeCoreAppUrl(CORE_APP_URL, isDevelopment);
  if (!safeDestination) return;
  const destination = new URL(safeDestination);
  destination.searchParams.set("returnTo", window.location.href);
  window.location.assign(destination.toString());
}
export const GOOGLE_WEB_CLIENT_ID = socialEnv.VITE_GOOGLE_CLIENT_ID?.trim() ?? "";
export const FACEBOOK_WEB_APP_ID = socialEnv.VITE_FACEBOOK_APP_ID?.trim() ?? "";

/** Resolve the canonical independent Pages origin for an AMAL application. */
export function getAmalAppUrl(app: "customer" | "artisan" | "reels" | "community" | "advertising" | "admin" | "organization"): string {
  if (app === "organization") return new URL("organization/", CORE_APP_URL).toString();
  const env = socialEnv[`VITE_${app.toUpperCase()}_APP_URL`]?.trim();
  const staging = new URL(CORE_APP_URL).hostname === "staging.amal-core.pages.dev";
  const expectedHosts = new Set([`amal-${app}.pages.dev`, `staging.amal-${app}.pages.dev`]);
  if (env) {
    try {
      const url = new URL(env);
      const canonicalPagesOrigin = url.protocol === "https:" && !url.port && expectedHosts.has(url.hostname);
      const localDevelopmentOrigin = isDevelopment && url.protocol === "http:" &&
        (url.hostname === "localhost" || url.hostname === "127.0.0.1");
      if ((canonicalPagesOrigin || localDevelopmentOrigin) &&
        (url.pathname === "/" || url.pathname === "") && !url.search && !url.hash) return url.toString();
    } catch { /* use the environment-matched canonical fallback */ }
  }
  // Independent applications must never silently fall back to Core sub-paths.
  // Local/staging development can override each origin with its VITE_*_APP_URL.
  return staging ? `https://staging.amal-${app}.pages.dev/` : `https://amal-${app}.pages.dev/`;
}
