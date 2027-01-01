import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

/** Validates frontend composition, navigation, deployment boundaries, and source-size budgets. */
export function validateFrontendArchitecture(
  root: string,
  shared: string,
  failures: string[],
  posix: (path: string) => string,
): void {
  const unifiedWorkspacePath = join(root, "apps/core/src/UnifiedWorkspace.tsx");
  const coreAppPath = join(root, "apps/core/src/App.tsx");
  const unifiedApps = ["customer", "artisan", "admin", "reels", "advertising", "community"];
  if (!existsSync(unifiedWorkspacePath) || !existsSync(coreAppPath)) {
    failures.push("unified Amal SPA shell is missing");
  } else {
    const workspaceLoaderPath = join(root, "apps/core/src/workspace-loader.tsx");
    const workspaceLoaderSource = existsSync(workspaceLoaderPath)
      ? readFileSync(workspaceLoaderPath, "utf8")
      : "";
    const coreSource = readFileSync(coreAppPath, "utf8");
    for (const app of unifiedApps) {
      if (!workspaceLoaderSource.includes(`../../${app}/src/App`) ||
          !workspaceLoaderSource.includes(`../../${app}/src/style.css?inline`)) {
        failures.push(`unified workspace is missing lazy screen or scoped style loading for ${app}`);
      }
      const appEntry = join(root, `apps/${app}/src/App.tsx`);
      if (existsSync(appEntry) && readFileSync(appEntry, "utf8").includes("AmalAppNavigation")) {
        failures.push(`apps/${app}: duplicate global navigation is forbidden inside unified workspace screens`);
      }
      // Each application owns an independent Pages origin. Its _redirects file
      // must preserve SPA deep links rather than redirecting to the Core origin.
      const redirects = join(root, `apps/${app}/public/_redirects`);
      if (!existsSync(redirects) ||
          !readFileSync(redirects, "utf8").includes("/* /index.html 200")) {
        failures.push(`apps/${app}: independent Pages SPA fallback is missing`);
      }
    }
    if (!coreSource.includes("<UnifiedWorkspace appId={activeApp}") ||
        coreSource.includes("/api/v1/accounts/handoff")) {
      failures.push("Core must mount workspace screens internally without URL handoff tokens");
    }
    const communitySource = readFileSync(join(root, "apps/community/src/App.tsx"), "utf8");
    const communityApiSource = readFileSync(join(root, "apps/community/src/communityApi.ts"), "utf8");
    if (/from\s+["']firebase(?:\/|["'])|initializeApp\s*\(/i.test(communitySource + communityApiSource)) {
      failures.push("Community must remain Firebase-free");
    }
    if (!/import\s*\{[^}]*\bapi\b[^}]*\}\s*from\s*["']@amal\/ui["']/.test(communityApiSource) ||
        !communityApiSource.includes("return api<T>(API+path")) {
      failures.push("Community must use the shared API client for bounded 401 refresh and request ID handling");
    }
  }

  const unifiedAppRoot = join(root, "apps/amal");
  const unifiedLoaderPath = join(root, "apps/amal/src/workspace-loader.tsx");
  const unifiedAuthPath = join(root, "apps/amal/src/useCoreApp.ts");
  const unifiedVitePath = join(unifiedAppRoot, "vite.config.ts");
  if (!existsSync(unifiedAppRoot) || !existsSync(unifiedLoaderPath) ||
      !existsSync(unifiedAuthPath) || !existsSync(unifiedVitePath)) {
    failures.push("apps/amal: unified SPA package, lazy workspace loader, or build configuration is missing");
  } else {
    const loader = readFileSync(unifiedLoaderPath, "utf8");
    const auth = readFileSync(unifiedAuthPath, "utf8");
    const vite = readFileSync(unifiedVitePath, "utf8");
    const shellPath = join(unifiedAppRoot, "src/UnifiedWorkspace.tsx");
    const entryPath = join(unifiedAppRoot, "src/main.tsx");
    const shell = existsSync(shellPath) ? readFileSync(shellPath, "utf8") : "";
    const entry = existsSync(entryPath) ? readFileSync(entryPath, "utf8") : "";
    if (!shell.includes("lazy(") || !shell.includes("<Suspense") || !shell.includes("WorkspaceErrorBoundary")) {
      failures.push("apps/amal: each workspace must load through React.lazy, Suspense, and an isolated retry boundary");
    }
    if (!entry.includes('import App from "./App"') || entry.includes("../../core/src/App")) {
      failures.push("apps/amal: the unified entry must own its app shell rather than importing the legacy Core entry");
    }
    for (const app of [...unifiedApps, "organization"]) {
      const expected = app === "organization"
        ? 'import("./OrganizationWorkspace")'
        : `import("../../${app}/src/App")`;
      if (!loader.includes(expected)) failures.push(`unified AMAL SPA is missing lazy loading for ${app}`);
    }
    if (auth.includes("navigateToAmalApp") || auth.includes("/api/v1/accounts/handoff")) {
      failures.push("unified AMAL SPA must use same-origin workspace navigation without handoff tokens");
    }
    if (!vite.includes('appId: "amal"') || !vite.includes("manifest: true")) {
      failures.push("unified AMAL SPA must build its own PWA identity and Vite manifest");
    }
    if (!existsSync(join(unifiedAppRoot, "functions/api/[[path]].ts")) ||
        !existsSync(join(root, "apps/core/public/_redirects"))) {
      failures.push("unified AMAL SPA is missing its same-origin API proxy or SPA fallback");
    }
    for (const workflowPath of [
      ".github/workflows/deploy-staging-pages.yml",
      ".github/workflows/deploy-frontends.yml",
    ]) {
      const workflowFile = join(root, workflowPath);
      if (existsSync(workflowFile)) {
        const workflow = readFileSync(workflowFile, "utf8");
        if (!workflow.includes("cd apps/amal") ||
            !workflow.includes("../backend/node_modules/.bin/wrangler pages deploy dist")) {
          failures.push(`${workflowPath}: Pages must deploy from apps/amal so its Functions directory is packaged`);
        }
      }
    }
  }

  const communityDeployPath = join(root, ".github/workflows/deploy-community.yml");
  if (existsSync(communityDeployPath)) {
    const workflow = readFileSync(communityDeployPath, "utf8");
    if (/^\\s+push:/m.test(workflow) ||
        !workflow.includes("AMAL Community Production Backup Restore Drill") ||
        !workflow.includes("production amal-community")) {
      failures.push("Community production deploy must be manual, backed up, and gated by its own restore drill");
    }
    if (workflow.includes("wrangler pages deploy") ||
        workflow.includes("apps/core/dist") ||
        workflow.includes("apps/amal/dist") ||
        workflow.includes("Build Community frontend") ||
        workflow.includes("Build Core with Community entry")) {
      failures.push("Community backend deployment must not overwrite the single unified AMAL Pages application");
    }
  }
  if (!existsSync(join(root, ".github/workflows/codeql.yml"))) {
    failures.push("CodeQL security analysis workflow is missing");
  }
  if (!existsSync(join(root, ".github/dependabot.yml"))) {
    failures.push("Dependabot update configuration is missing");
  }

  const thinEntryPoints = [
    ["apps/admin/src/App.tsx", 2048],
    ["apps/customer/src/App.tsx", 2048],
    ["apps/artisan/src/App.tsx", 2048],
    ["shared/ui/src/index.ts", 512],
    ["apps/backend/src/modules/organizations/organizations.routes.ts", 2048],
    ["apps/backend/src/modules/advertising/advertising.routes.ts", 2048],
    ["apps/reels/src/App.tsx", 21000],
    ["apps/customer/src/useCustomerDashboard.tsx", 11000],
    ["apps/customer/src/ArtisanProfilePage.tsx", 6000],
    ["apps/artisan/src/useArtisanDashboard.ts", 8500],
    ["apps/artisan/src/screens/ArtisanDashboardView.tsx", 6500],
    ["apps/core/src/OrganizationWorkspace.tsx", 6000],
    ["apps/community/src/App.tsx", 8000],
    ["apps/advertising/src/App.tsx", 6000],
  ] as const;
  for (const [path, maxCharacters] of thinEntryPoints) {
    const absolutePath = join(root, path);
    if (!existsSync(absolutePath)) {
      failures.push(`${path}: structural entry point is missing`);
    } else if (readFileSync(absolutePath, "utf8").length > maxCharacters) {
      failures.push(`${path}: entry point exceeds ${maxCharacters} characters; move feature logic into cohesive modules`);
    }
  }
  function walkBudgetFiles(dir: string): string[] {
    if (!existsSync(dir)) return [];
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      const path = join(dir, entry.name);
      return entry.isDirectory()
        ? walkBudgetFiles(path)
        : /\.(ts|tsx|css)$/.test(entry.name) &&
          !/\.(test|spec)\.tsx?$/.test(entry.name) &&
          !entry.name.endsWith(".d.ts")
          ? [path]
          : [];
    });
  }

  const sourceFileBudget = 16 * 1024;
  for (const file of [...walkBudgetFiles(join(root, "apps")), ...walkBudgetFiles(shared)]) {
    const size = readFileSync(file, "utf8").length;
    if (size > sourceFileBudget) {
      failures.push(`${posix(relative(root, file))}: production source exceeds 16 KB; split by responsibility before adding more logic`);
    }
  }

  const navigationSource = readFileSync(join(root, "shared/ui/src/navigation.ts"), "utf8");
  if (!navigationSource.includes('"aria-disabled": entry.lockedReason ? true : undefined') ||
      !navigationSource.includes("يتطلب حساب حرفي معتمد") ||
      !navigationSource.includes("يتطلب صلاحية إدارة")) {
    failures.push("workspace navigation must explain role-restricted destinations accessibly");
  }
  const workspaceUxSource = readFileSync(join(root, "apps/core/src/UnifiedWorkspace.tsx"), "utf8");
  if (!workspaceUxSource.includes("WorkspaceErrorBoundary") ||
      !workspaceUxSource.includes("workspaceLoadErrorMessage") ||
      !workspaceUxSource.includes("setAttempt(value => value + 1)")) {
    failures.push("lazy workspace failures must be isolated and retryable without a full reload");
  }
  const customerUxSource = readFileSync(join(root, "apps/customer/src/useCustomerDashboard.tsx"), "utf8");
  const customerDraftSource = readFileSync(join(root, "apps/customer/src/useCustomerRequestDraft.ts"), "utf8");
  if (!customerDraftSource.includes("amal.customer.request-draft.v1:") ||
      !customerUxSource.includes("requestDraftOwner")) {
    failures.push("customer service-request drafts must persist locally per account");
  }
  const independentAppsE2eSource = readFileSync(join(root, "tests/e2e/core.spec.ts"), "utf8");
  for (const scenario of [
    "Core opens Reels on the same origin without exchanging a session handoff",
    "Core home explains restricted customer artisan and admin workspaces",
    "customer service request draft survives reload and is scoped to the signed-in account",
  ]) {
    if (!independentAppsE2eSource.includes(scenario)) {
      failures.push(`independent-app E2E coverage is missing: ${scenario}`);
    }
  }
  const playwrightConfig = readFileSync(join(root, "playwright.config.ts"), "utf8");
  if (!playwrightConfig.includes("VITE_CORE_APP_URL=http://127.0.0.1:4176/")) {
    failures.push("Core E2E server must use its own canonical auth origin");
  }
}
