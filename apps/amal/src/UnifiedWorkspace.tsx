import { Component, lazy, Suspense, useMemo, useState, type ComponentType, type LazyExoticComponent, type MouseEvent, type ReactNode } from "react";
import { loadWorkspace, type WorkspaceAppId } from "./workspace-loader";
import { scopeWorkspaceStyles } from "./workspace-styles";

export type { WorkspaceAppId } from "./workspace-loader";

function createLazyWorkspace(appId: WorkspaceAppId): LazyExoticComponent<ComponentType> {
  return lazy(async () => {
    const bundle = await loadWorkspace(appId);
    const Screen = bundle.Screen;
    const LoadedWorkspace: ComponentType = () => (
      <>
        <style data-amal-workspace-style>{scopeWorkspaceStyles(appId, bundle.css)}</style>
        <Screen />
      </>
    );
    return { default: LoadedWorkspace };
  });
}

function workspaceLoadErrorMessage(cause: unknown): string {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return "الاتصال بالإنترنت غير متاح. تحقق من الشبكة ثم أعد المحاولة؛ لن تغادر هذه الصفحة.";
  }
  const message = cause instanceof Error ? cause.message : "";
  if (/401|403|انتهت الجلسة|صلاحية/i.test(message)) {
    return "انتهت الجلسة أو لا تسمح الصلاحيات بفتح هذه المساحة. ارجع إلى الرئيسية وسجّل الدخول مجدداً.";
  }
  if (/5\d\d|server|الخادم/i.test(message)) {
    return "الخادم لا يستجيب حالياً. أعد المحاولة بعد لحظات.";
  }
  return "تعذر تحميل هذه المساحة. تحقق من الاتصال ثم أعد المحاولة.";
}

class WorkspaceErrorBoundary extends Component<
  { children: ReactNode; onRetry: () => void },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error("AMAL workspace load or render failed:", error);
  }

  render() {
    if (this.state.error) {
      return (
        <section className="amal-workspace-error" role="alert">
          <h2>تعذر فتح هذه المساحة</h2>
          <p>{workspaceLoadErrorMessage(this.state.error)}</p>
          <button type="button" onClick={this.props.onRetry}>إعادة المحاولة</button>
        </section>
      );
    }
    return this.props.children;
  }
}

function WorkspaceLoading() {
  return (
    <section className="amal-workspace-loading" role="status" aria-live="polite">
      <span className="amal-workspace-spinner" aria-hidden="true" />
      <p>جارٍ تحميل المساحة المطلوبة…</p>
    </section>
  );
}

export default function UnifiedWorkspace({
  appId,
  onNavigate,
}: {
  appId: WorkspaceAppId;
  onNavigate: (url: string) => void;
}) {
  const [attempt, setAttempt] = useState(0);
  const WorkspaceScreen = useMemo(() => createLazyWorkspace(appId), [appId, attempt]);

  function handleNavigationClick(event: MouseEvent<HTMLElement>): void {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest("a[href]");
    if (!(anchor instanceof HTMLAnchorElement)) return;
    const destination = new URL(anchor.href, window.location.href);
    const current = new URL(window.location.href);
    const appHost = destination.hostname.match(/^(?:staging\.)?amal-(customer|artisan|admin|reels|community|advertising)\.pages\.dev$/);
    const isWorkspacePath = /^\/(customer|artisan|admin|organization|reels|community|advertising)(?:\/|$)/.test(destination.pathname);
    const isCoreHost = destination.hostname === "amal-core.pages.dev" ||
      destination.hostname === window.location.hostname;
    const isCoreHome = isCoreHost && destination.pathname === "/" && !destination.hash;
    const returnTo = destination.searchParams.get("returnTo");
    if (isCoreHost && destination.pathname === current.pathname && !returnTo) return;
    if (!appHost && !isWorkspacePath && !isCoreHome && !returnTo) return;
    event.preventDefault();
    onNavigate(destination.toString());
  }

  return (
    <section className="amal-workspace-content" data-amal-workspace={appId} onClick={handleNavigationClick}>
      <WorkspaceErrorBoundary
        key={appId + ":" + attempt}
        onRetry={() => setAttempt((value) => value + 1)}
      >
        <Suspense fallback={<WorkspaceLoading />}>
          <WorkspaceScreen />
        </Suspense>
      </WorkspaceErrorBoundary>
    </section>
  );
}
