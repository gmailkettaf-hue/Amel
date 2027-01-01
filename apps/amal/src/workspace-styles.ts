import type { WorkspaceAppId } from "./workspace-loader";

import { normalizeLegacyPalette } from "./workspace-palette";

/**
 * Keeps legacy workspace selectors inside their own shell. External font imports
 * stay at stylesheet top level because CSS forbids @import inside @scope.
 */
export function scopeWorkspaceStyles(appId: WorkspaceAppId, css: string): string {
  const imports: string[] = [];
  const rules = normalizeLegacyPalette(css.replace(/^\s*@import\s+[^;]+;\s*/gm, (statement) => {
    imports.push(statement.trim());
    return "";
  }));
  const scopedRules = rules
    .replace(/:root\b/g, ":scope")
    .replace(/\b(?:html|body)\b(?=\s*(?:[.#:[>+~,{]))/g, ":scope");
  const scope = ".amal-workspace-content[data-amal-workspace=\"" + appId + "\"]";
  const sharedVisualRules = [
    ":scope { font-family: var(--amal-font-body, \"IBM Plex Sans Arabic\", system-ui, sans-serif); color: var(--amal-color-text, #263f57); background: var(--amal-nav-page-bg, #f7fbff); --amal-plum-950: var(--amal-color-brand-strong, #174b7d); --amal-plum-800: var(--amal-color-brand, #2563a6); --amal-mauve: var(--amal-color-accent, #e8a23a); --amal-rose-paper: var(--amal-color-brand-soft, #eaf3fb); --amal-charcoal: var(--amal-color-text, #263f57); --amal-ink: var(--amal-color-text, #263f57); --amal-muted: var(--amal-color-muted, #71869b); --amal-line: var(--amal-color-border, #dce7f1); --amal-surface: var(--amal-color-surface, #fff); --amal-primary: var(--amal-color-brand, #2563a6); --amal-primary-hover: var(--amal-color-brand-strong, #174b7d); --amal-accent: var(--amal-color-accent, #e8a23a); --amal-accent-soft: var(--amal-color-accent-soft, #fff6e8); --plum: var(--amal-color-brand, #2563a6); --plum-deep: var(--amal-color-brand-strong, #174b7d); --mauve: var(--amal-color-accent, #e8a23a); --paper: var(--amal-nav-page-bg, #f7fbff); --surface: var(--amal-color-surface, #fff); --ink: var(--amal-color-text, #263f57); --muted: var(--amal-color-muted, #71869b); --line: var(--amal-color-border, #dce7f1); }",
    ":scope :is(.topbar, .site-header, .sidebar) { background-color: var(--amal-glass, rgba(255,255,255,.78)); color: var(--amal-nav-page-text, #263f57); border-color: var(--amal-color-border, #dce7f1); }",
    ":scope :is(.panel, .account-card, .artisan-card, .request-panel, .request-card, .metric-card, .service-card, .composer, .post, .empty, .empty-state, .auth-card, .auth-panel, .content-panel, .upload-panel, .chat-panel, .discovery-strip, .category-tile, .campaign-card, .notice-panel) { background-color: var(--amal-glass, rgba(255,255,255,.78)); border-color: var(--amal-color-border, #dce7f1); box-shadow: var(--amal-glass-shadow, 0 12px 34px rgba(49,91,130,.09)); }",
    ":scope :is(.primary, .primary-button, .submit-button) { background-color: var(--amal-color-brand, #2563a6); color: #fff; border-color: transparent; border-radius: var(--amal-radius-md, 10px); }",
    ":scope :is(input, select, textarea) { border-color: var(--amal-color-border, #dce7f1) !important; }",
    ":scope :is(.org-empty, .org-panel, .org-selector, .org-record, .org-metrics article, .org-inline-form) { background-color: var(--amal-glass, rgba(255,255,255,.78)); border-color: var(--amal-color-border, #dce7f1); box-shadow: var(--amal-glass-shadow, 0 12px 34px rgba(49,91,130,.09)); }",
    ":scope .org-workspace { color: var(--amal-color-text, #263f57); }",
    ":scope :is(.org-header, .org-tabs) { border-color: var(--amal-color-border, #dce7f1); }",
    ":scope :is(.org-header h1, .org-summary h2, .org-empty h2, .org-panel-heading h3, .org-metrics strong, .org-record h4, .org-table td) { color: var(--amal-color-text, #263f57); }",
    ":scope :is(.org-eyebrow, .org-section-label, .org-header p, .org-loading, .org-summary p, .org-panel-heading > span, .org-record p, .org-record-meta, .org-table th) { color: var(--amal-color-muted, #71869b); }",
    ":scope :is(.org-mark, .org-role-chip, .org-pill, .org-tabs button.active) { background-color: var(--amal-color-brand-soft, #eaf3fb); color: var(--amal-color-brand, #2563a6); border-color: var(--amal-color-border, #dce7f1); }",
    ":scope .org-notice { background-color: var(--amal-color-brand-soft, #eaf3fb); color: var(--amal-color-brand-strong, #174b7d); border-color: var(--amal-color-border, #dce7f1); }",
    ":scope .org-primary { background-color: var(--amal-color-brand, #2563a6); color: #fff; border-color: var(--amal-color-brand, #2563a6); }",
    ":scope :is(.org-secondary, .org-record-actions button) { background-color: var(--amal-color-surface-subtle, #f8fafc); color: var(--amal-color-brand, #2563a6); border-color: var(--amal-color-border, #dce7f1); }",
    ":scope .org-record-actions button.org-danger { background-color: #fff4f3; color: var(--amal-color-danger, #b91c1c); border-color: #f1caca; }",
    ":scope .advertising-app { background-color: var(--amal-nav-page-bg, #f7fbff); color: var(--amal-nav-page-text, #263f57); }",
    ":scope .community .intro { background: linear-gradient(120deg, #eaf3fb, #dcecf9); border: 1px solid var(--amal-color-border, #dce7f1); box-shadow: var(--amal-glass-shadow, 0 12px 34px rgba(49,91,130,.09)); color: var(--amal-color-brand-strong, #174b7d); }",
    ":scope .community .intro :is(small, p) { color: var(--amal-color-muted, #71869b); }",
    ":scope .community .intro h1 { color: var(--amal-color-brand-strong, #174b7d); }",
    ":scope .community .intro em { color: var(--amal-color-brand, #2563a6); }",
    ":scope .community .intro-symbol { color: var(--amal-color-brand, #2563a6); }",
    ":scope .auth-page { color: var(--amal-color-text, #263f57); background: radial-gradient(ellipse at 15% 15%, #eaf3fb 0, transparent 35%), var(--amal-nav-page-bg, #f7fbff); }",
    ":scope .auth-card { background: var(--amal-glass, rgba(255,255,255,.92)); border-color: var(--amal-color-border, #dce7f1); box-shadow: var(--amal-glass-shadow, 0 18px 48px rgba(49,91,130,.12)); color: var(--amal-color-text, #263f57); }",
    ":scope .auth-card .brand-lockup { color: var(--amal-color-text, #263f57); }",
    ":scope .auth-card .brand-lockup b { color: var(--amal-color-muted, #71869b); }",
    ":scope .auth-card .brand-mark { background: var(--amal-color-brand-soft, #eaf3fb); color: var(--amal-color-brand, #2563a6); }",
    ":scope .auth-card .eyebrow { color: var(--amal-color-brand, #2563a6); }",
    ":scope .auth-card h1 { color: var(--amal-color-text, #263f57); }",
    ":scope .auth-card h1 em { color: var(--amal-color-brand, #2563a6); }",
    ":scope .auth-card > p { color: var(--amal-color-muted, #71869b); }",
    ":scope .auth-card label { color: var(--amal-color-text, #263f57); }",
    ":scope .auth-card input { background: #fff; border-color: var(--amal-color-border, #dce7f1); color: var(--amal-color-text, #263f57); }",
    ":scope .auth-card input:focus { border-color: var(--amal-color-brand, #2563a6); }",
    ":scope .auth-card .primary-button { background: var(--amal-color-brand, #2563a6); color: #fff; }",
    ":scope .auth-page .back-core { color: var(--amal-color-brand, #2563a6); }",
    ":scope .auth-card .auth-footnote { color: var(--amal-color-muted, #71869b); }",
    ":scope .advertising-app :is(.side-link, .logout-button, .workspace-label, .live-state, .account-chip) { color: var(--amal-color-muted, #71869b); }",
    ":scope .advertising-app .side-link.selected { background: var(--amal-color-brand-soft, #eaf3fb); border-color: var(--amal-color-border, #dce7f1); color: var(--amal-color-brand, #2563a6); }",
    ":scope .advertising-app :is(.account-avatar, .empty-symbol) { background: var(--amal-color-brand-soft, #eaf3fb); color: var(--amal-color-brand, #2563a6); border-color: var(--amal-color-border, #dce7f1); }",
    ":scope .advertising-app .welcome-panel { background: linear-gradient(115deg, #eaf3fb, #dcecf9 60%, #f7fbff); border-color: var(--amal-color-border, #dce7f1); color: var(--amal-color-brand-strong, #174b7d); }",
    ":scope .advertising-app .welcome-copy h2 { color: var(--amal-color-brand-strong, #174b7d); }",
    ":scope .advertising-app .welcome-copy p { color: var(--amal-color-muted, #71869b); }",
    ":scope .advertising-app .welcome-index { color: var(--amal-color-muted, #71869b); }",
    ":scope .advertising-app .account-chip { background: var(--amal-color-surface, #fff); border-color: var(--amal-color-border, #dce7f1); color: var(--amal-color-muted, #71869b); }",
    ":scope .advertising-app .topbar-actions a { color: var(--amal-color-brand, #2563a6); }",
    ":scope .advertising-app .sidebar-bottom { border-color: var(--amal-color-border, #dce7f1); }",
    ":scope .advertising-app .account-copy small { color: var(--amal-color-muted, #71869b); }",
    ":scope .advertising-app .metric-card { color: var(--amal-color-text, #263f57); }",
    ":scope .advertising-app .metric-card :is(span, small) { color: var(--amal-color-muted, #71869b); }",
    ":scope .advertising-app .metric-card strong { color: var(--amal-color-text, #263f57); }",
    ":scope .advertising-app .empty-workspace { border-color: var(--amal-color-border, #dce7f1); }",
    ":scope .advertising-app .empty-workspace p { color: var(--amal-color-muted, #71869b); }",
    ":scope .advertising-app .planned-tag { background: var(--amal-color-surface-subtle, #f8fafc); border-color: var(--amal-color-border, #dce7f1); color: var(--amal-color-muted, #71869b); }",
    ":scope .advertising-app .app-footer { border-color: var(--amal-color-border, #dce7f1); color: var(--amal-color-muted, #71869b); }",
    ":scope .advertising-app .app-footer a { color: var(--amal-color-brand, #2563a6); }",
    ":scope .advertising-app .status-banner.info { background: var(--amal-color-brand-soft, #eaf3fb); border-color: var(--amal-color-border, #dce7f1); color: var(--amal-color-brand, #2563a6); }",
    ":scope .advertising-app .data-form { background: var(--amal-glass, rgba(255,255,255,.92)); border-color: var(--amal-color-border, #dce7f1); }",
    ":scope .advertising-app :is(.data-form label, .field-inline) { color: var(--amal-color-text, #263f57); }",
    ":scope .advertising-app :is(.data-form input, .data-form select, .field-inline select) { background: #fff; border-color: var(--amal-color-border, #dce7f1); color: var(--amal-color-text, #263f57); }",
    ":scope .advertising-app .table-wrap th { background: var(--amal-color-surface-subtle, #f8fafc); color: var(--amal-color-muted, #71869b); }",
    ":scope .advertising-app .table-wrap :is(th, td) { border-color: var(--amal-color-border, #dce7f1); }",
    ":scope .advertising-app .table-wrap td { color: var(--amal-color-text, #263f57); }",
    ":scope .advertising-app .table-wrap tbody tr:hover { background: var(--amal-color-brand-soft, #eaf3fb); }",
    ":scope .advertising-app :is(.table-action, .secondary-button) { background: var(--amal-color-surface-subtle, #f8fafc); border-color: var(--amal-color-border, #dce7f1); color: var(--amal-color-brand, #2563a6); }",
    ":scope .advertising-app .action-row button { background: var(--amal-color-surface-subtle, #f8fafc); border-color: var(--amal-color-border, #dce7f1); color: var(--amal-color-brand, #2563a6); }",
    ":scope .advertising-app .action-row button:first-child { background: #e8f4eb; border-color: #bce0c8; color: #245d42; }",
    ":scope .advertising-app .action-row button:last-child { background: #fff0ed; border-color: #efd9d4; color: #a43e35; }",
    ":scope .advertising-app .status-pill.status-approved { background: #e8f4eb; border-color: #bce0c8; color: #245d42; }",
    ":scope .advertising-app .status-pill.status-rejected { background: #fff0ed; border-color: #efd9d4; color: #a43e35; }",
    ":scope .advertising-app .status-pill.status-pending_review { background: #fff6e8; border-color: #e8cc9a; color: #946321; }",
    ":scope .advertising-app .status-banner.warning { background: #fff6e8; border-color: #e8cc9a; color: #946321; }",
    ":scope .advertising-app .status-pill { border-color: var(--amal-color-border, #dce7f1); color: var(--amal-color-muted, #71869b); }",
    ":scope .advertising-app .account-details :is(dt, dd) { color: var(--amal-color-text, #263f57); }",
    ":scope .advertising-app .muted-copy { color: var(--amal-color-muted, #71869b); }",
  ].join("\n");
  return (imports.length ? imports.join("\n") + "\n" : "") +
    "@scope (" + scope + ") {\n" + scopedRules + "\n" + sharedVisualRules + "\n}";
}
