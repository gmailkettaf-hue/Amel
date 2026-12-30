import type { ComponentType } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";

export type WorkspaceAppId = "customer" | "artisan" | "admin" | "organization" | "reels" | "advertising" | "community";

export type WorkspaceBundle = {
  Screen: ComponentType;
  css: string;
};

type CssModule = { default: string };
type CssModule = { default: string };

export async function loadWorkspace(appId: WorkspaceAppId): Promise<WorkspaceBundle> {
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
    case "organization": {
      const [screen, styles] = await Promise.all([
        import("./OrganizationWorkspace"),
        import("./organization.css?inline") as Promise<CssModule>,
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
