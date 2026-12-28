import { useEffect, useState, type ComponentType } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";

export type WorkspaceAppId = "customer" | "artisan" | "admin" | "reels" | "advertising" | "community";

type WorkspaceBundle = {
  Screen: ComponentType;
  css: string;
};

type CssModule = { default: string };

async function loadWorkspace(appId: WorkspaceAppId): Promise<WorkspaceBundle> {
  switch (appId) {
    case "customer": {
      const [screen, profile, styles] = await Promise.all([
        import("../../customer/src/App"),
        import("../../customer/src/ArtisanProfilePage"),
        import("../../customer/src/style.css?inline") as Promise<CssModule>,
      ]);
      const CustomerRoutes: ComponentType = () => (
        <BrowserRouter basename="/customer">
          <Routes>
            <Route path="/" element={<screen.default />} />
            <Route path="/artisans/:artisanId" element={<profile.default />} />
            <Route path="*" element={<screen.default />} />
          </Routes>
        </BrowserRouter>
      );
      return { Screen: CustomerRoutes, css: styles.default };
    }
    case "artisan": {
      const [screen, styles] = await Promise.all([
        import("../../artisan/src/App"),
        import("../../artisan/src/style.css?inline") as Promise<CssModule>,
      ]);
      return { Screen: screen.default, css: styles.default };
    }
    case "admin": {
      const [screen, styles] = await Promise.all([
        import("../../admin/src/App"),
        import("../../admin/src/style.css?inline") as Promise<CssModule>,
      ]);
      return { Screen: screen.default, css: styles.default };
    }
    case "reels": {
      const [screen, styles] = await Promise.all([
        import("../../reels/src/App"),
        import("../../reels/src/style.css?inline") as Promise<CssModule>,
      ]);
      return { Screen: screen.default, css: styles.default };
    }
    case "advertising": {
      const [screen, styles] = await Promise.all([
        import("../../advertising/src/App"),
        import("../../advertising/src/style.css?inline") as Promise<CssModule>,
      ]);
      return { Screen: screen.default, css: styles.default };
    }
    case "community": {
      const [screen, styles] = await Promise.all([
        import("../../community/src/App"),
        import("../../community/src/style.css?inline") as Promise<CssModule>,
      ]);
      return { Screen: screen.default, css: styles.default };
    }
  }
}

export default function UnifiedWorkspace({ appId }: { appId: WorkspaceAppId }) {
  const [bundle, setBundle] = useState<WorkspaceBundle | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setBundle(null);
    setError("");
    void loadWorkspace(appId).then((loaded) => {
      if (active) setBundle(loaded);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "تعذر تحميل مساحة أمال.");
    });
    return () => { active = false; };
  }, [appId]);

  if (error) {
    return <section className="amal-workspace-error" role="alert">
      <h2>تعذر فتح هذه المساحة</h2>
      <p>{error}</p>
      <button type="button" onClick={() => window.location.reload()}>إعادة المحاولة</button>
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
    <section className="amal-workspace-content" data-amal-workspace={appId}>
      <style data-amal-workspace-style>{bundle.css}</style>
      <Screen />
    </section>
  );
}
