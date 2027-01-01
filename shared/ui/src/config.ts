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
export function isCoreAuthOrigin(origin: string, coreAppUrl = CORE_APP_URL): boolean {
  try {
    const candidate = new URL(origin);
    const core = new URL(coreAppUrl);
    if (candidate.origin === core.origin) return true;
    return candidate.protocol === "https:" && candidate.port === "" &&
      (candidate.hostname === "amal-glass-preview.pages.dev" ||
        candidate.hostname.endsWith(".amal-glass-preview.pages.dev"));
  } catch {
    return false;
  }
}

export function isCoreAuthHost(): boolean {
  if (typeof window === "undefined") return false;
  return isCoreAuthOrigin(window.location.origin);
}
export function redirectToCoreAuth(): void {
  if (typeof window === "undefined") return;
  const safeDestination = safeCoreAppUrl(CORE_APP_URL, isDevelopment);
  if (!safeDestination) return;
  const destination = new URL(safeDestination);
  destination.searchParams.set("returnTo", window.location.href);
  window.location.assign(destination.toString());
}
// Public OAuth Web Client ID shared with the Worker configuration and CI fallback.
export const GOOGLE_WEB_CLIENT_ID = socialEnv.VITE_GOOGLE_CLIENT_ID?.trim() ||
  "940636767744-qn83qab8gq83qrlof3c1cjmv1e2816dp.apps.googleusercontent.com";
export const FACEBOOK_WEB_APP_ID = socialEnv.VITE_FACEBOOK_APP_ID?.trim() ?? "";

type AmalWorkspaceId = "customer" | "artisan" | "reels" | "community" | "advertising" | "admin";

export function safeAmalAppUrl(
  value: string | null | undefined,
  app: AmalWorkspaceId,
  coreAppUrl: string,
  development: boolean,
): string | undefined {
  const safe = safeHttpUrl(value);
  if (!safe) return undefined;
  const url = new URL(safe);
  const core = new URL(coreAppUrl);
  const expectedHosts = new Set(["amal-" + app + ".pages.dev", "staging.amal-" + app + ".pages.dev"]);
  const canonicalIndependentOrigin = url.protocol === "https:" && !url.port &&
    expectedHosts.has(url.hostname) && url.pathname === "/";
  const canonicalUnifiedPath = url.protocol === "https:" && !url.port &&
    url.origin === core.origin && url.pathname === "/" + app + "/";
  const localDevelopmentOrigin = development && url.protocol === "http:" &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1") &&
    (url.pathname === "/" || url.pathname === "/" + app + "/");
  if ((!canonicalIndependentOrigin && !canonicalUnifiedPath && !localDevelopmentOrigin) ||
      url.search || url.hash) return undefined;
  return url.toString();
}

/** Resolve either a legacy Pages origin or the workspace path on the unified AMAL origin. */
export function getAmalAppUrl(app: AmalWorkspaceId | "organization"): string {
  if (app === "organization") return new URL("organization/", CORE_APP_URL).toString();
  const env = socialEnv["VITE_" + app.toUpperCase() + "_APP_URL"]?.trim();
  const configured = safeAmalAppUrl(env, app, CORE_APP_URL, isDevelopment);
  if (configured) return configured;
  const staging = new URL(CORE_APP_URL).hostname === "staging.amal-core.pages.dev";
  return staging ? "https://staging.amal-" + app + ".pages.dev/" : "https://amal-" + app + ".pages.dev/";
}
