import { useEffect, useRef, useState } from "react";
import { isAdminRole, restoreSession, type AmalSession } from "@amal/ui";
import { workspaceAppFromPath } from "./core-routing";
import type { WorkspaceAppId } from "./UnifiedWorkspace";
import { useCoreSponsoredInventory } from "./useCoreSponsoredInventory";

const CORE_WORKSPACE_STATE = "amalCoreWorkspaceNavigation";

function hasCoreWorkspaceEntry(): boolean {
  const state: unknown = window.history.state;
  return Boolean(state && typeof state === "object" && (state as Record<string, unknown>)[CORE_WORKSPACE_STATE] === true);
}

/** Coordinates Core authentication, session restoration, and Core-only workspace routing. */
export function useCoreApp() {
  const sponsoredInventory = useCoreSponsoredInventory();
  const [session, setSession] = useState<AmalSession | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const authGenerationRef = useRef(0);
  const [activeApp, setActiveApp] = useState<WorkspaceAppId | null>(() => {
    const requestedApp = workspaceAppFromPath(window.location.pathname);
    if (!requestedApp || hasCoreWorkspaceEntry()) return requestedApp;
    // A workspace URL is not an entry point: only Core-created history entries may open it.
    window.history.replaceState({}, "", "/");
    return null;
  });

  function navigateToWorkspace(appId: WorkspaceAppId | null, suffix = "", search = "", hash = ""): void {
    const pathname = appId ? `/${appId}${suffix}` : "/";
    window.history.pushState(appId ? { [CORE_WORKSPACE_STATE]: true } : {}, "", new URL(`${pathname}${search}${hash}`, window.location.origin));
    window.dispatchEvent(new PopStateEvent("popstate"));
    setActiveApp(appId);
    setAuthError("");
  }

  async function continueToDestination(destinationUrl: string, currentSession: AmalSession | null = session): Promise<void> {
    try {
      const requestedDestination = new URL(destinationUrl, window.location.href);
      const returnTo = requestedDestination.searchParams.get("returnTo");
      const destination = returnTo && currentSession
        ? new URL(returnTo, requestedDestination.origin)
        : requestedDestination;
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
      const isAdmin = isAdminRole(roles);
      const allowed = Boolean(targetApp && (targetApp === "reels" || (roles.length > 0 && (
        (targetApp === "customer" && roles.includes("customer")) ||
        (targetApp === "artisan" && roles.includes("artisan")) ||
        (targetApp === "admin" && isAdmin) ||
        (targetApp !== "customer" && targetApp !== "artisan" && targetApp !== "admin")
      ))));
      const localDevelopment = import.meta.env.DEV && destination.protocol === "http:" &&
        (destination.hostname === "localhost" || destination.hostname === "127.0.0.1");
      const knownAmalHost = Boolean(hostMatch ||
        destination.hostname === window.location.hostname ||
        destination.hostname === "amal-core.pages.dev" ||
        destination.hostname === "staging.amal-core.pages.dev");
      if (!knownAmalHost || (!localDevelopment && destination.protocol !== "https:") || !allowed || !targetApp) {
        throw new Error("حسابك لا يملك صلاحية فتح هذه المساحة في أمال.");
      }

      const suffix = pathApp
        ? destination.pathname.slice(`/${pathApp}`.length) || "/"
        : destination.pathname || "/";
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
    let restoreTimeoutId = 0;
    const restoreTimeout = new Promise<null>(resolve => {
      restoreTimeoutId = window.setTimeout(() => resolve(null), 8000);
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
    return () => {
      active = false;
      window.clearTimeout(restoreTimeoutId);
    };
  }, []);
  useEffect(() => {
    const syncRoute = () => {
      const requestedApp = workspaceAppFromPath(window.location.pathname);
      if (requestedApp && !hasCoreWorkspaceEntry()) {
        window.history.replaceState({}, "", "/");
        setActiveApp(null);
        return;
      }
      setActiveApp(requestedApp);
    };
    const syncLogout = () => {
      authGenerationRef.current += 1;
      setSession(null);
      if (workspaceAppFromPath(window.location.pathname) === "reels") {
        setActiveApp("reels");
        return;
      }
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
    const allowed = activeApp === "reels" ||
      (activeApp === "customer" ? roles.includes("customer")
        : activeApp === "artisan" ? roles.includes("artisan")
        : activeApp === "admin" ? isAdminRole(roles)
        : roles.length > 0);
    if (!allowed) {
      window.history.replaceState({}, "", "/");
      setActiveApp(null);
      setAuthError("هذا الحساب لا يملك صلاحية فتح هذه المساحة.");
    }
  }, [session, activeApp]);

  return { ...sponsoredInventory, session, setSession, authLoading, setAuthLoading, authError, setAuthError, authGenerationRef, activeApp, setActiveApp, navigateToWorkspace, continueToDestination, consumeReturnTo, onAuthenticated };
}
