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
    ":scope { font-family: var(--amal-font-body, \"IBM Plex Sans Arabic\", system-ui, sans-serif); color: var(--amal-color-text, #254b3a); background: var(--amal-nav-page-bg, #f5fbf7); --amal-plum-950: var(--amal-color-brand-strong, #17583e); --amal-plum-800: var(--amal-color-brand, #237c57); --amal-mauve: var(--amal-color-accent, #e8a23a); --amal-rose-paper: var(--amal-color-brand-soft, #eff8f2); --amal-charcoal: var(--amal-color-text, #254b3a); --amal-ink: var(--amal-color-text, #254b3a); --amal-muted: var(--amal-color-muted, #688474); --amal-line: var(--amal-color-border, #d6e9dd); --amal-surface: var(--amal-color-surface, #fff); --amal-primary: var(--amal-color-brand, #237c57); --amal-primary-hover: var(--amal-color-brand-strong, #17583e); --amal-accent: var(--amal-color-accent, #e8a23a); --amal-accent-soft: var(--amal-color-accent-soft, #fff6e8); --plum: var(--amal-color-brand, #237c57); --plum-deep: var(--amal-color-brand-strong, #17583e); --mauve: var(--amal-color-accent, #e8a23a); --paper: var(--amal-nav-page-bg, #f5fbf7); --surface: var(--amal-color-surface, #fff); --ink: var(--amal-color-text, #254b3a); --muted: var(--amal-color-muted, #688474); --line: var(--amal-color-border, #d6e9dd); }",
    ":scope :is(.topbar, .site-header, .sidebar) { background-color: var(--amal-glass, rgba(255,255,255,.78)); color: var(--amal-nav-page-text, #254b3a); border-color: var(--amal-glass-border, rgba(255,255,255,.9)); box-shadow: var(--amal-glass-shadow, 0 14px 38px rgba(28,105,69,.14)); -webkit-backdrop-filter: blur(var(--amal-glass-blur, 20px)) saturate(155%); backdrop-filter: blur(var(--amal-glass-blur, 20px)) saturate(155%); }",
    ":scope :is(.panel, .account-card, .artisan-card, .request-panel, .request-card, .metric-card, .service-card, .composer, .post, .empty, .empty-state, .auth-card, .auth-panel, .content-panel, .upload-panel, .chat-panel, .discovery-strip, .category-tile, .campaign-card, .notice-panel) { background-color: var(--amal-glass, rgba(232,247,237,.78)); border-color: var(--amal-glass-border, rgba(255,255,255,.9)); box-shadow: var(--amal-glass-shadow, 0 14px 38px rgba(28,105,69,.14)); -webkit-backdrop-filter: blur(var(--amal-glass-blur, 20px)) saturate(145%); backdrop-filter: blur(var(--amal-glass-blur, 20px)) saturate(145%); }",
    ":scope :is(.primary, .primary-button, .submit-button) { background-color: var(--amal-color-brand, #237c57); color: #fff; border-color: transparent; border-radius: var(--amal-radius-md, 10px); }",
    ":scope :is(input, select, textarea) { border-color: var(--amal-color-border, #d6e9dd) !important; }",
    ":scope :is(.org-empty, .org-panel, .org-selector, .org-record, .org-metrics article, .org-inline-form) { background-color: var(--amal-glass, rgba(255,255,255,.78)); border-color: var(--amal-color-border, #d6e9dd); box-shadow: var(--amal-glass-shadow, 0 12px 34px rgba(35,124,87,.09)); }",
    ":scope .org-workspace { color: var(--amal-color-text, #254b3a); }",
    ":scope :is(.org-header, .org-tabs) { border-color: var(--amal-color-border, #d6e9dd); }",
    ":scope :is(.org-header h1, .org-summary h2, .org-empty h2, .org-panel-heading h3, .org-metrics strong, .org-record h4, .org-table td) { color: var(--amal-color-text, #254b3a); }",
    ":scope :is(.org-eyebrow, .org-section-label, .org-header p, .org-loading, .org-summary p, .org-panel-heading > span, .org-record p, .org-record-meta, .org-table th) { color: var(--amal-color-muted, #688474); }",
    ":scope :is(.org-mark, .org-role-chip, .org-pill, .org-tabs button.active) { background-color: var(--amal-color-brand-soft, #eff8f2); color: var(--amal-color-brand, #237c57); border-color: var(--amal-color-border, #d6e9dd); }",
    ":scope .org-notice { background-color: var(--amal-color-brand-soft, #eff8f2); color: var(--amal-color-brand-strong, #17583e); border-color: var(--amal-color-border, #d6e9dd); }",
    ":scope .org-primary { background-color: var(--amal-color-brand, #237c57); color: #fff; border-color: var(--amal-color-brand, #237c57); }",
    ":scope :is(.org-secondary, .org-record-actions button) { background-color: var(--amal-color-surface-subtle, #f5fbf7); color: var(--amal-color-brand, #237c57); border-color: var(--amal-color-border, #d6e9dd); }",
    ":scope .org-record-actions button.org-danger { background-color: #fff4f3; color: var(--amal-color-danger, #b91c1c); border-color: #f1caca; }",
    ":scope .advertising-app { background-color: var(--amal-nav-page-bg, #f5fbf7); color: var(--amal-nav-page-text, #254b3a); }",
    ":scope .community .intro { background: linear-gradient(120deg, #eff8f2, #e6f4eb); border: 1px solid var(--amal-color-border, #d6e9dd); box-shadow: var(--amal-glass-shadow, 0 12px 34px rgba(35,124,87,.09)); color: var(--amal-color-brand-strong, #17583e); }",
    ":scope .community .intro :is(small, p) { color: var(--amal-color-muted, #688474); }",
    ":scope .community .intro h1 { color: var(--amal-color-brand-strong, #17583e); }",
    ":scope .community .intro em { color: var(--amal-color-brand, #237c57); }",
    ":scope .community .intro-symbol { color: var(--amal-color-brand, #237c57); }",
    ":scope .auth-page { color: var(--amal-color-text, #254b3a); background: radial-gradient(ellipse at 15% 15%, #eff8f2 0, transparent 35%), var(--amal-nav-page-bg, #f5fbf7); }",
    ":scope .auth-card { background: var(--amal-glass, rgba(255,255,255,.92)); border-color: var(--amal-color-border, #d6e9dd); box-shadow: var(--amal-glass-shadow, 0 18px 48px rgba(35,124,87,.12)); color: var(--amal-color-text, #254b3a); }",
    ":scope .auth-card .brand-lockup { color: var(--amal-color-text, #254b3a); }",
    ":scope .auth-card .brand-lockup b { color: var(--amal-color-muted, #688474); }",
    ":scope .auth-card .brand-mark { background: var(--amal-color-brand-soft, #eff8f2); color: var(--amal-color-brand, #237c57); }",
    ":scope .auth-card .eyebrow { color: var(--amal-color-brand, #237c57); }",
    ":scope .auth-card h1 { color: var(--amal-color-text, #254b3a); }",
    ":scope .auth-card h1 em { color: var(--amal-color-brand, #237c57); }",
    ":scope .auth-card > p { color: var(--amal-color-muted, #688474); }",
    ":scope .auth-card label { color: var(--amal-color-text, #254b3a); }",
    ":scope .auth-card input { background: #fff; border-color: var(--amal-color-border, #d6e9dd); color: var(--amal-color-text, #254b3a); }",
    ":scope .auth-card input:focus { border-color: var(--amal-color-brand, #237c57); }",
    ":scope .auth-card .primary-button { background: var(--amal-color-brand, #237c57); color: #fff; }",
    ":scope .auth-page .back-core { color: var(--amal-color-brand, #237c57); }",
    ":scope .auth-card .auth-footnote { color: var(--amal-color-muted, #688474); }",
    ":scope .advertising-app :is(.side-link, .logout-button, .workspace-label, .live-state, .account-chip) { color: var(--amal-color-muted, #688474); }",
    ":scope .advertising-app .side-link.selected { background: var(--amal-color-brand-soft, #eff8f2); border-color: var(--amal-color-border, #d6e9dd); color: var(--amal-color-brand, #237c57); }",
    ":scope .advertising-app :is(.account-avatar, .empty-symbol) { background: var(--amal-color-brand-soft, #eff8f2); color: var(--amal-color-brand, #237c57); border-color: var(--amal-color-border, #d6e9dd); }",
    ":scope .advertising-app .welcome-panel { background: linear-gradient(115deg, #eff8f2, #e6f4eb 60%, #f5fbf7); border-color: var(--amal-color-border, #d6e9dd); color: var(--amal-color-brand-strong, #17583e); }",
    ":scope .advertising-app .welcome-copy h2 { color: var(--amal-color-brand-strong, #17583e); }",
    ":scope .advertising-app .welcome-copy p { color: var(--amal-color-muted, #688474); }",
    ":scope .advertising-app .welcome-index { color: var(--amal-color-muted, #688474); }",
    ":scope .advertising-app .account-chip { background: var(--amal-color-surface, #fff); border-color: var(--amal-color-border, #d6e9dd); color: var(--amal-color-muted, #688474); }",
    ":scope .advertising-app .topbar-actions a { color: var(--amal-color-brand, #237c57); }",
    ":scope .advertising-app .sidebar-bottom { border-color: var(--amal-color-border, #d6e9dd); }",
    ":scope .advertising-app .account-copy small { color: var(--amal-color-muted, #688474); }",
    ":scope .advertising-app .metric-card { color: var(--amal-color-text, #254b3a); }",
    ":scope .advertising-app .metric-card :is(span, small) { color: var(--amal-color-muted, #688474); }",
    ":scope .advertising-app .metric-card strong { color: var(--amal-color-text, #254b3a); }",
    ":scope .advertising-app .empty-workspace { border-color: var(--amal-color-border, #d6e9dd); }",
    ":scope .advertising-app .empty-workspace p { color: var(--amal-color-muted, #688474); }",
    ":scope .advertising-app .planned-tag { background: var(--amal-color-surface-subtle, #f5fbf7); border-color: var(--amal-color-border, #d6e9dd); color: var(--amal-color-muted, #688474); }",
    ":scope .advertising-app .app-footer { border-color: var(--amal-color-border, #d6e9dd); color: var(--amal-color-muted, #688474); }",
    ":scope .advertising-app .app-footer a { color: var(--amal-color-brand, #237c57); }",
    ":scope .advertising-app .status-banner.info { background: var(--amal-color-brand-soft, #eff8f2); border-color: var(--amal-color-border, #d6e9dd); color: var(--amal-color-brand, #237c57); }",
    ":scope .advertising-app .data-form { background: var(--amal-glass, rgba(255,255,255,.92)); border-color: var(--amal-color-border, #d6e9dd); }",
    ":scope .advertising-app :is(.data-form label, .field-inline) { color: var(--amal-color-text, #254b3a); }",
    ":scope .advertising-app :is(.data-form input, .data-form select, .field-inline select) { background: #fff; border-color: var(--amal-color-border, #d6e9dd); color: var(--amal-color-text, #254b3a); }",
    ":scope .advertising-app .table-wrap th { background: var(--amal-color-surface-subtle, #f5fbf7); color: var(--amal-color-muted, #688474); }",
    ":scope .advertising-app .table-wrap :is(th, td) { border-color: var(--amal-color-border, #d6e9dd); }",
    ":scope .advertising-app .table-wrap td { color: var(--amal-color-text, #254b3a); }",
    ":scope .advertising-app .table-wrap tbody tr:hover { background: var(--amal-color-brand-soft, #eff8f2); }",
    ":scope .advertising-app :is(.table-action, .secondary-button) { background: var(--amal-color-surface-subtle, #f5fbf7); border-color: var(--amal-color-border, #d6e9dd); color: var(--amal-color-brand, #237c57); }",
    ":scope .advertising-app .action-row button { background: var(--amal-color-surface-subtle, #f5fbf7); border-color: var(--amal-color-border, #d6e9dd); color: var(--amal-color-brand, #237c57); }",
    ":scope .advertising-app .action-row button:first-child { background: #e8f4eb; border-color: #bce0c8; color: #245d42; }",
    ":scope .advertising-app .action-row button:last-child { background: #fff0ed; border-color: #efd9d4; color: #a43e35; }",
    ":scope .advertising-app .status-pill.status-approved { background: #e8f4eb; border-color: #bce0c8; color: #245d42; }",
    ":scope .advertising-app .status-pill.status-rejected { background: #fff0ed; border-color: #efd9d4; color: #a43e35; }",
    ":scope .advertising-app .status-pill.status-pending_review { background: #fff6e8; border-color: #e8cc9a; color: #946321; }",
    ":scope .advertising-app .status-banner.warning { background: #fff6e8; border-color: #e8cc9a; color: #946321; }",
    ":scope .advertising-app .status-pill { border-color: var(--amal-color-border, #d6e9dd); color: var(--amal-color-muted, #688474); }",
    ":scope .advertising-app .account-details :is(dt, dd) { color: var(--amal-color-text, #254b3a); }",
    ":scope .advertising-app .muted-copy { color: var(--amal-color-muted, #688474); }",
  ].join("\n");
  return (imports.length ? imports.join("\n") + "\n" : "") +
    "@scope (" + scope + ") {\n" + scopedRules + "\n" + sharedVisualRules + "\n}";
}
