import { Component, useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { loadWorkspace, type WorkspaceAppId, type WorkspaceBundle } from "./workspace-loader";

export type { WorkspaceAppId } from "./workspace-loader";

class WorkspaceErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error("AMAL workspace render failed:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <section className="amal-workspace-error" role="alert">
          <h2>تعذر عرض هذه المساحة</h2>
          <p>حدث خلل داخل هذه المساحة. يمكنك إعادة المحاولة دون مغادرة بقية منصة أمال.</p>
          <button type="button" onClick={() => this.setState({ hasError: false })}>إعادة المحاولة</button>
        </section>
      );
    }
    return this.props.children;
  }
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

export default function UnifiedWorkspace({ appId, onNavigate }: { appId: WorkspaceAppId; onNavigate: (url: string) => void }) {
  const [bundle, setBundle] = useState<WorkspaceBundle | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setBundle(null);
    setError("");
    void loadWorkspace(appId).then((loaded) => {
      if (active) setBundle(loaded);
    }).catch((cause: unknown) => {
      if (active) setError(workspaceLoadErrorMessage(cause));
    });
    return () => { active = false; };
  }, [appId, attempt]);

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
    onNavigate(returnTo || destination.toString());
  }

  if (error) {
    return <section className="amal-workspace-error" role="alert">
      <h2>تعذر فتح هذه المساحة</h2>
      <p>{error}</p>
      <button type="button" onClick={() => setAttempt(value => value + 1)}>إعادة المحاولة</button>
    </section>;
  }

  if (!bundle) {
    return <section className="amal-workspace-loading" role="status" aria-live="polite">
      <span className="amal-workspace-spinner" aria-hidden="true" />
      <p>جارٍ تحميل المساحة المطلوبة…</p>
    </section>;
  }

  const Screen = bundle.Screen;
  return (
    <section className="amal-workspace-content" data-amal-workspace={appId} onClick={handleNavigationClick}>
      <style data-amal-workspace-style>{bundle.css}</style>
      <WorkspaceErrorBoundary key={appId}><Screen /></WorkspaceErrorBoundary>
    </section>
  );
}
