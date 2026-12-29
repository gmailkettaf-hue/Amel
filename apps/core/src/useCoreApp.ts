import { useEffect, useRef, useState } from "react";
import { api, restoreSession, type AmalSession } from "@amal/ui";
import { workspaceAppFromPath } from "./core-routing";
import type { WorkspaceAppId } from "./UnifiedWorkspace";

type SponsoredCreative = { campaign_id: string; creative_id: string; title: string; destination_url: string; impressionToken: string; clickToken: string };

/** Owns Core authentication, routing, session restoration and sponsored inventory. */
export function useCoreApp() {
  const [sponsored, setSponsored] = useState<SponsoredCreative[]>([]);
  const [session, setSession] = useState<AmalSession | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const authGenerationRef = useRef(0);
  const [activeApp, setActiveApp] = useState<WorkspaceAppId | null>(() => workspaceAppFromPath(window.location.pathname));

  function navigateToWorkspace(appId: WorkspaceAppId | null, suffix = "", search = "", hash = ""): void {
    const pathname = appId ? `/${appId}${suffix}` : "/";
    window.history.pushState({}, "", `${pathname}${search}${hash}`);
    window.dispatchEvent(new PopStateEvent("popstate"));
    setActiveApp(appId);
    setAuthError("");
  }

  async function continueToDestination(destinationUrl: string, currentSession: AmalSession | null = session): Promise<void> {
    try {
      const destination = new URL(destinationUrl, window.location.href);
      const hostMatch = destination.hostname.match(/^(?:staging\.)?amal-(customer|artisan|admin|reels|community|advertising)\.pages\.dev$/);
      const pathApp = workspaceAppFromPath(destination.pathname);
      const targetApp = (hostMatch?.[1] as WorkspaceAppId | undefined) ?? pathApp;
      const isCoreDestination = !targetApp && (
        destination.hostname === window.location.hostname ||
        destination.hostname === "amal-core.pages.dev" ||
        destination.hostname === "localhost" ||
        destination.hostname === "127.0.0.1"
      );

      if (!targetApp && isCoreDestination) {
        navigateToWorkspace(null, "", destination.search, destination.hash);
        return;
      }

      const roles = currentSession?.user.roles ?? [];
      const isAdmin = roles.includes("admin") || roles.includes("super_admin");
      const allowed = Boolean(targetApp && roles.length > 0 && (
        (targetApp === "customer" && roles.includes("customer")) ||
        (targetApp === "artisan" && roles.includes("artisan")) ||
        (targetApp === "admin" && isAdmin) ||
        (targetApp !== "customer" && targetApp !== "artisan" && targetApp !== "admin")
      ));
      const localDevelopment = import.meta.env.DEV && destination.protocol === "http:" &&
        (destination.hostname === "localhost" || destination.hostname === "127.0.0.1");
      if ((!localDevelopment && destination.protocol !== "https:") || !allowed || !targetApp) {
        throw new Error("حسابك لا يملك صلاحية فتح هذه المساحة في أمال.");
      }

      const isCanonicalAppHost = Boolean(hostMatch);
      const suffix = isCanonicalAppHost
        ? (destination.pathname === "/" ? "" : destination.pathname)
        : (pathApp ? destination.pathname.slice(`/${pathApp}`.length) : "");
      navigateToWorkspace(targetApp, suffix, destination.search, destination.hash);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "تعذر فتح المساحة المطلوبة.");
    }
  }

  function consumeReturnTo(): string | null {
    const current = new URL(window.location.href);
    const destination = current.searchParams.get("returnTo");
    if (destination) {
      current.searchParams.delete("returnTo");
      window.history.replaceState({}, "", `${current.pathname}${current.search}${current.hash}`);
    }
    return destination;
  }

  function onAuthenticated(current: AmalSession): void {
    authGenerationRef.current += 1;
    setAuthLoading(false);
    setSession(current);
    setAuthError("");
    const returnTo = consumeReturnTo();
    if (returnTo) void continueToDestination(returnTo, current);
  }

  useEffect(() => {
    let active = true;
    const restoreGeneration = authGenerationRef.current;
    const restoreTimeout = new Promise<null>(resolve => {
      window.setTimeout(() => resolve(null), 8000);
    });
    const restoreRequest = Promise.resolve().then(() => restoreSession());
    void Promise.race([restoreRequest, restoreTimeout]).then(current => {
      if (!active || authGenerationRef.current !== restoreGeneration || !current) return;
      setSession(current);
      const returnTo = consumeReturnTo();
      if (returnTo) void continueToDestination(returnTo, current);
    }).catch(error => {
      if (active && authGenerationRef.current === restoreGeneration) {
        setAuthError(error instanceof Error ? error.message : "تعذر استعادة الجلسة.");
      }
    }).finally(() => { if (active) setAuthLoading(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const syncRoute = () => setActiveApp(workspaceAppFromPath(window.location.pathname));
    const syncLogout = () => {
      authGenerationRef.current += 1;
      setSession(null);
      setActiveApp(null);
      window.history.replaceState({}, "", "/");
    };
    window.addEventListener("popstate", syncRoute);
    window.addEventListener("amal:session-cleared", syncLogout);
    return () => {
      window.removeEventListener("popstate", syncRoute);
      window.removeEventListener("amal:session-cleared", syncLogout);
    };
  }, []);

  useEffect(() => {
    if (!session || !activeApp) return;
    const roles = session.user.roles ?? [];
    const allowed = activeApp === "customer" ? roles.includes("customer")
      : activeApp === "artisan" ? roles.includes("artisan")
      : activeApp === "admin" ? roles.includes("admin") || roles.includes("super_admin")
      : roles.length > 0;
    if (!allowed) {
      window.history.replaceState({}, "", "/");
      setActiveApp(null);
      setAuthError("هذا الحساب لا يملك صلاحية فتح هذه المساحة.");
    }
  }, [session, activeApp]);

  const sponsoredRequestRef = useRef(0);
  const impressionTokenRef = useRef("");
  useEffect(() => {
    const requestId = ++sponsoredRequestRef.current;
    void api<{ items: SponsoredCreative[] }>("/api/v1/advertising/inventory?surface=core")
      .then(result => {
        if (requestId !== sponsoredRequestRef.current) return;
        setSponsored(result.items);
        const first = result.items[0];
        if (first && impressionTokenRef.current !== first.impressionToken) {
          impressionTokenRef.current = first.impressionToken;
          void api("/api/v1/advertising/events", {
            method: "POST",
            body: JSON.stringify({ trackingToken: first.impressionToken }),
          }).catch(() => undefined);
        }
      })
      .catch(() => {
        if (requestId === sponsoredRequestRef.current) setSponsored([]);
      });
    return () => { sponsoredRequestRef.current += 1; };
  }, []);

  return { sponsored, setSponsored, session, setSession, authLoading, setAuthLoading, authError, setAuthError, authGenerationRef, activeApp, setActiveApp, navigateToWorkspace, continueToDestination, consumeReturnTo, onAuthenticated, sponsoredRequestRef, impressionTokenRef };
}
