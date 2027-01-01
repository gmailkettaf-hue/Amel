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
body{color:var(--amal-nav-page-text);background:var(--amal-nav-page-bg)}
.topbar{background:var(--amal-nav-bg)!important;border-color:var(--amal-nav-bg-strong)!important;color:var(--amal-nav-text)}
.topbar .brand,.topbar nav a,.topbar .dashboard-nav a,.topbar-actions a{color:var(--amal-nav-text)!important}
.topbar .brand span{color:var(--amal-nav-accent)!important}
.topbar .ghost{border-color:var(--amal-nav-border);background:var(--amal-nav-bg-strong);color:var(--amal-nav-text)}
.primary,.primary-button{background:var(--amal-nav-bg-strong);border-color:var(--amal-nav-bg-strong)}
.primary:hover,.primary-button:hover{background:var(--amal-nav-bg)}
.panel,.account-card,.artisan-card,.request-panel,.request-card,.metric-card{border-color:var(--amal-nav-line)}
.amal-workspace-home{padding-bottom:calc(108px + env(safe-area-inset-bottom))}
.amal-global-nav{position:fixed;left:50%;right:auto;inset-inline-start:auto;bottom:calc(12px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:80;display:flex;align-items:stretch;justify-content:space-around;gap:4px;width:min(900px,calc(100vw - 24px));min-height:68px;padding:8px;border:1px solid rgba(255,255,255,.9);border-radius:27px;background:rgba(231,247,237,.62);color:#315d48;box-shadow:0 16px 42px rgba(25,104,69,.18),inset 0 1px 0 rgba(255,255,255,.96);-webkit-backdrop-filter:blur(16px) saturate(160%);backdrop-filter:blur(16px) saturate(160%);font-family:inherit}
.amal-global-nav a{display:flex;flex:1 1 0;min-width:0;align-items:center;justify-content:center;flex-direction:column;gap:4px;min-height:52px;padding:5px 3px;border:1px solid transparent;border-radius:18px;color:#527564;text-decoration:none;font-size:10px;white-space:nowrap;transition:background .15s ease,border-color .15s ease}
.amal-global-nav a:hover,.amal-global-nav a:focus-visible{background:rgba(255,255,255,.52);border-color:rgba(255,255,255,.92);outline-offset:2px}
.amal-global-nav a[aria-current=page]{background:rgba(255,255,255,.72);border-color:rgba(255,255,255,.95);color:#176347;font-weight:800;box-shadow:0 5px 14px rgba(37,112,76,.1)}
.amal-global-nav a[aria-disabled=true]{opacity:.55;cursor:not-allowed;background:rgba(255,255,255,.18)}
.amal-global-nav-icon{display:grid;place-items:center;width:30px;height:30px;border-radius:11px;background:rgba(255,255,255,.66);color:#218457;font-size:17px;line-height:1}
.amal-global-nav a:nth-child(2) .amal-global-nav-icon{color:#2875c7}
.amal-global-nav a:nth-child(3) .amal-global-nav-icon{color:#a66b22}
.amal-global-nav a:nth-child(4) .amal-global-nav-icon{color:#0b9188}
.amal-global-nav a:nth-child(5) .amal-global-nav-icon{color:#7658c5}
.amal-global-nav a:nth-child(6) .amal-global-nav-icon{color:#287f9a}
.amal-global-nav a:nth-child(7) .amal-global-nav-icon{color:#3976b8}
.amal-global-nav a:nth-child(8) .amal-global-nav-icon{color:#526b84}
.amal-global-nav-status{position:fixed;z-index:90;inset-inline:12px;bottom:calc(94px + env(safe-area-inset-bottom));margin:0 auto;width:fit-content;max-width:calc(100vw - 24px);padding:8px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.85);background:rgba(231,247,237,.72);color:#285b43;font-size:12px;box-shadow:0 8px 24px rgba(25,104,69,.16);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}
@media(max-width:700px){.amal-global-nav{justify-content:flex-start;gap:3px;min-height:64px;padding:7px;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none}.amal-global-nav::-webkit-scrollbar{display:none}.amal-global-nav a{flex:0 0 68px;min-height:50px;padding:4px 2px;font-size:9px}.amal-global-nav-icon{width:28px;height:28px;font-size:16px}.amal-global-nav-status{bottom:calc(88px + env(safe-area-inset-bottom))}}
@media(max-width:360px){.amal-global-nav a{flex-basis:61px}}
@media(prefers-reduced-transparency:reduce){.amal-global-nav{background:#eff8f2;-webkit-backdrop-filter:none;backdrop-filter:none}}
@media(prefers-reduced-motion:reduce){.amal-global-nav a{transition:none}}
`;

export function AmalAppNavigation({ currentApp, roles, onNavigate }: AmalAppNavigationProps): React.ReactElement | null {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const isAdmin = isAdminRole(roles);
  const destinations = AMAL_APP_DESTINATIONS.filter((entry) => Boolean(entry.href)).map((entry) => {
    const lockedReason = roles.length === 0 && entry.id !== "core" && entry.id !== "reels"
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
    React.createElement("nav", { className: "amal-global-nav", "aria-label": "التنقل بين تطبيقات أمال", "aria-busy": busy },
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
    ),
    error ? React.createElement("p", { className: "amal-global-nav-status", role: "alert" }, error) : null,
  );
}
