import type { ComponentType } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";

export type WorkspaceAppId = "customer" | "artisan" | "admin" | "organization" | "reels" | "advertising" | "community";

export type WorkspaceBundle = {
  Screen: ComponentType;
  css: string;
};

type CssModule = { default: string };

function combineStyles(...styles: CssModule[]): string {
  return styles.map((style) => style.default).join("\n");
}

/** Loads each workspace's complete legacy stylesheet set as one lazy, isolated bundle. */
export async function loadWorkspace(appId: WorkspaceAppId): Promise<WorkspaceBundle> {
  switch (appId) {
    case "customer": {
      const [screen, profile, base, styles01, styles02, styles03, styles04] = await Promise.all([
        import("../../customer/src/App"),
        import("../../customer/src/ArtisanProfilePage"),
        import("../../customer/src/style.css?inline") as Promise<CssModule>,
        import("../../customer/src/styles/01.css?inline") as Promise<CssModule>,
        import("../../customer/src/styles/02.css?inline") as Promise<CssModule>,
        import("../../customer/src/styles/03.css?inline") as Promise<CssModule>,
        import("../../customer/src/styles/04.css?inline") as Promise<CssModule>,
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
      return { Screen: CustomerRoutes, css: combineStyles(base, styles01, styles02, styles03, styles04) };
    }
    case "artisan": {
      const [screen, base, styles01, styles02] = await Promise.all([
        import("../../artisan/src/App"),
        import("../../artisan/src/style.css?inline") as Promise<CssModule>,
        import("../../artisan/src/styles/01.css?inline") as Promise<CssModule>,
        import("../../artisan/src/styles/02.css?inline") as Promise<CssModule>,
      ]);
      return { Screen: screen.default, css: combineStyles(base, styles01, styles02) };
    }
    case "admin": {
      const [screen, base, styles01, styles02, styles03] = await Promise.all([
        import("../../admin/src/App"),
        import("../../admin/src/style.css?inline") as Promise<CssModule>,
        import("../../admin/src/styles/01.css?inline") as Promise<CssModule>,
        import("../../admin/src/styles/02.css?inline") as Promise<CssModule>,
        import("../../admin/src/styles/03.css?inline") as Promise<CssModule>,
      ]);
      return { Screen: screen.default, css: combineStyles(base, styles01, styles02, styles03) };
    }
    case "reels": {
      const [screen, base, styles01, styles02] = await Promise.all([
        import("../../reels/src/App"),
        import("../../reels/src/style.css?inline") as Promise<CssModule>,
        import("../../reels/src/styles/01.css?inline") as Promise<CssModule>,
        import("../../reels/src/styles/02.css?inline") as Promise<CssModule>,
      ]);
      return { Screen: screen.default, css: combineStyles(base, styles01, styles02) };
    }
    case "advertising": {
      const [screen, base, styles01, authStyles, styles02, styles03] = await Promise.all([
        import("../../advertising/src/App"),
        import("../../advertising/src/style.css?inline") as Promise<CssModule>,
        import("../../advertising/src/styles/01.css?inline") as Promise<CssModule>,
        import("../../advertising/src/styles/auth.css?inline") as Promise<CssModule>,
        import("../../advertising/src/styles/02.css?inline") as Promise<CssModule>,
        import("../../advertising/src/styles/03.css?inline") as Promise<CssModule>,
      ]);
      return { Screen: screen.default, css: combineStyles(base, styles01, authStyles, styles02, styles03) };
    }
    case "organization": {
      const [screen, styles] = await Promise.all([
        import("./OrganizationWorkspace"),
        import("./organization.css?inline") as Promise<CssModule>,
      ]);
      return { Screen: screen.default, css: styles.default };
    }
    case "community": {
      const [screen, base, interactions] = await Promise.all([
        import("../../community/src/App"),
        import("../../community/src/style.css?inline") as Promise<CssModule>,
        import("../../community/src/community-interactions.css?inline") as Promise<CssModule>,
      ]);
      return { Screen: screen.default, css: combineStyles(base, interactions) };
    }
  }
}
