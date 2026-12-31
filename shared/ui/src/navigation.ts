import React from "react";
import { api } from "./session";
import { isAdminRole } from "./roles";
import { CORE_APP_URL, getAmalAppUrl } from "./config";

export type AmalAppId = "core" | "customer" | "artisan" | "organization" | "reels" | "community" | "advertising" | "admin";
type AmalAppNavigationProps = {
  currentApp: AmalAppId;
  roles: string[];
  onNavigate?: (url: string) => void | Promise<void>;
};

const workspaceUrl = (path: string): string => new URL(path, CORE_APP_URL).toString();
const configuredAppUrl = (app: Exclude<AmalAppId, "core">): string => app === "organization" ? workspaceUrl("organization/") : getAmalAppUrl(app);
const AMAL_APP_DESTINATIONS: Array<{ id: AmalAppId; title: string; href: string | null; icon: string; role?: string }> = [
  { id: "core", title: "الرئيسية", href: CORE_APP_URL, icon: "⌂" },
  { id: "customer", title: "الزبائن", href: configuredAppUrl("customer"), icon: "⌕", role: "customer" },
  { id: "artisan", title: "الحرفي", href: configuredAppUrl("artisan"), icon: "⌑", role: "artisan" },
  { id: "organization", title: "المؤسسات", href: configuredAppUrl("organization"), icon: "▦" },
  { id: "reels", title: "Reels", href: configuredAppUrl("reels"), icon: "▶" },
  { id: "community", title: "المنشورات", href: configuredAppUrl("community"), icon: "▤" },
  { id: "advertising", title: "الإعلانات", href: configuredAppUrl("advertising"), icon: "◈" },
  { id: "admin", title: "الإدارة", href: configuredAppUrl("admin"), icon: "⚙", role: "admin" },
];

export async function navigateToAmalApp(targetUrl: string): Promise<void> {
  const result = await api<{ code?: unknown }>("/api/v1/accounts/handoff", {
    method: "POST",
    body: JSON.stringify({ targetUrl }),
  });
  if (typeof result?.code !== "string" || result.code.trim().length < 40) {
    throw new Error("تعذر إنشاء رابط انتقال آمن إلى التطبيق. أعد المحاولة.");
  }
  const destination = new URL(targetUrl, window.location.href);
  const originalHash = destination.hash;
  const fragment = new URLSearchParams();
  fragment.set("amal_handoff", result.code);
  if (originalHash) fragment.set("returnHash", originalHash);
  destination.hash = fragment.toString();
  window.location.assign(destination.toString());
}

export function AmalBrandMark(props: { size?: number; className?: string } = {}): React.ReactElement {
  const size = props.size ?? 24;
  return React.createElement("svg", {
    viewBox: "0 0 64 64",
    width: size,
    height: size,
    className: props.className,
    fill: "none",
    xmlns: "http://www.w3.org/2000/svg",
    "aria-hidden": true,
    focusable: false,
  },
    React.createElement("circle", { cx: 17, cy: 32, r: 10, stroke: "currentColor", strokeWidth: 6 }),
    React.createElement("path", {
      d: "M27 32H55M44 32V42M52 32V38",
      stroke: "currentColor",
      strokeWidth: 6,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    }),
  );
}

const AMAL_NAV_STYLES = `
body{color:var(--amal-nav-page-text);background:var(--amal-nav-page-bg)}\n.topbar{background:var(--amal-nav-bg)!important;border-color:var(--amal-nav-bg-strong)!important;color:var(--amal-nav-text)}\n.topbar .brand,.topbar nav a,.topbar .dashboard-nav a,.topbar-actions a{color:var(--amal-nav-text)!important}\n.topbar .brand span{color:var(--amal-nav-accent)!important}\n.topbar .ghost{border-color:var(--amal-nav-border);background:var(--amal-nav-bg-strong);color:var(--amal-nav-text)}\n.primary,.primary-button{background:var(--amal-nav-bg-strong);border-color:var(--amal-nav-bg-strong)}\n.primary:hover,.primary-button:hover{background:var(--amal-nav-bg)}\n.panel,.account-card,.artisan-card,.request-panel,.request-card,.metric-card{border-color:var(--amal-nav-line)}\n.amal-global-nav{position:sticky;top:0;z-index:60;display:flex;align-items:center;justify-content:center;gap:5px;min-height:54px;padding:7px 12px;background:var(--amal-nav-bg);color:var(--amal-nav-text);border-bottom:1px solid var(--amal-nav-bg-strong);box-shadow:0 7px 20px rgba(48,32,61,.12);font-family:inherit}
.amal-global-nav a{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:38px;padding:7px 13px;border:1px solid transparent;border-radius:999px;color:var(--amal-nav-muted);text-decoration:none;font-size:12px;white-space:nowrap;transition:background .15s ease,border-color .15s ease}
.amal-global-nav a:hover,.amal-global-nav a:focus-visible{background:var(--amal-nav-bg-strong);border-color:var(--amal-nav-border);outline-offset:2px}
.amal-global-nav a[aria-current=page]{background:var(--amal-nav-accent);color:var(--amal-nav-bg);font-weight:700}\n.amal-global-nav a[aria-disabled=true]{opacity:.58;cursor:not-allowed;border-color:var(--amal-nav-bg-strong);background:var(--amal-nav-status-bg)}\n.amal-global-nav a[aria-disabled=true]:hover{background:var(--amal-nav-status-bg);border-color:var(--amal-nav-bg-strong)}
.amal-global-nav-icon{font-size:15px;line-height:1}
.amal-global-nav-status{position:fixed;z-index:60;inset-inline:12px;bottom:72px;margin:0 auto;width:fit-content;max-width:calc(100vw - 24px);padding:8px 12px;border-radius:10px;background:var(--amal-nav-status-bg);color:var(--amal-nav-text);font-size:12px;box-shadow:0 6px 20px #0003}
@media(max-width:700px){.amal-global-nav{position:sticky;top:0;justify-content:flex-start;gap:3px;min-height:50px;padding:6px 8px;overflow-x:auto;overscroll-behavior-x:contain}.amal-global-nav a{flex:0 0 auto;min-width:58px;min-height:40px;flex-direction:column;gap:2px;padding:4px 9px;font-size:10px}.amal-global-nav-icon{font-size:16px}.amal-global-nav-status{bottom:18px}}
@media(prefers-reduced-motion:reduce){.amal-global-nav a{transition:none}}
`;

export function AmalAppNavigation({ currentApp, roles, onNavigate }: AmalAppNavigationProps): React.ReactElement | null {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const isAdmin = isAdminRole(roles);
  const destinations = AMAL_APP_DESTINATIONS.filter((entry) => Boolean(entry.href)).map((entry) => {
    const lockedReason = roles.length === 0 && entry.id !== "core"
      ? "يتطلب اعتماد الحساب"
      : entry.id === "customer" && !roles.includes("customer")
      ? "يتطلب حساب زبون"
      : entry.id === "artisan" && !roles.includes("artisan")
        ? "يتطلب حساب حرفي معتمد"
        : entry.id === "admin" && !isAdmin
          ? "يتطلب صلاحية إدارة"
          : "";
    return { ...entry, lockedReason };
  });
  async function open(url: string): Promise<void> {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (onNavigate) await onNavigate(url);
      else await navigateToAmalApp(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر الانتقال إلى مساحة أمال.");
    } finally {
      setBusy(false);
    }
  }
  return React.createElement(React.Fragment, null,
    React.createElement("style", null, AMAL_NAV_STYLES),
    roles.length ? React.createElement("nav", { className: "amal-global-nav", "aria-label": "التنقل بين تطبيقات أمال", "aria-busy": busy },
      ...destinations.map((entry) => React.createElement("a", {
        key: entry.id,
        href: entry.href ?? undefined,
        "aria-current": currentApp === entry.id ? "page" : undefined,
        "aria-disabled": entry.lockedReason ? true : undefined,
        "aria-label": entry.lockedReason ? `${entry.title} — ${entry.lockedReason}` : undefined,
        title: entry.lockedReason || entry.title,
        onClick: (event: React.MouseEvent<HTMLAnchorElement>) => {
          event.preventDefault();
          if (entry.lockedReason) { setError(entry.lockedReason); return; }
          if (entry.id !== currentApp && entry.href) void open(entry.href);
        },
      },
        React.createElement("span", { className: "amal-global-nav-icon", "aria-hidden": true }, entry.icon),
        React.createElement("span", null, entry.title),
      )),
    ) : null,
    error ? React.createElement("p", { className: "amal-global-nav-status", role: "alert" }, error) : null,
  );
}
