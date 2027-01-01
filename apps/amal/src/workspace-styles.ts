import type { WorkspaceAppId } from "./workspace-loader";

/**
 * Keeps legacy workspace selectors inside their own shell. External font imports
 * stay at stylesheet top level because CSS forbids @import inside @scope.
 */
export function scopeWorkspaceStyles(appId: WorkspaceAppId, css: string): string {
  const imports: string[] = [];
  const rules = css.replace(/^\s*@import\s+[^;]+;\s*/gm, (statement) => {
    imports.push(statement.trim());
    return "";
  });
  const scopedRules = rules.replace(/:root\b/g, ":scope");
  const scope = ".amal-workspace-content[data-amal-workspace=\"" + appId + "\"]";
  const sharedVisualRules = [
    ":scope { font-family: var(--amal-font-body, \"IBM Plex Sans Arabic\", system-ui, sans-serif); color: var(--amal-color-text, #263f57); background: var(--amal-nav-page-bg, #f7fbff); }",
    ":scope :is(.topbar, .site-header, .sidebar) { background-color: var(--amal-glass, rgba(255,255,255,.78)); color: var(--amal-nav-page-text, #263f57); border-color: var(--amal-color-border, #dce7f1); }",
    ":scope :is(.panel, .account-card, .artisan-card, .request-panel, .request-card, .metric-card, .service-card, .composer, .post, .empty, .empty-state, .auth-card, .auth-panel, .content-panel, .upload-panel, .chat-panel, .discovery-strip, .category-tile, .campaign-card, .notice-panel) { background-color: var(--amal-glass, rgba(255,255,255,.78)); border-color: var(--amal-color-border, #dce7f1); box-shadow: var(--amal-glass-shadow, 0 12px 34px rgba(49,91,130,.09)); }",
    ":scope :is(.primary, .primary-button, .submit-button) { background-color: var(--amal-color-brand, #2563a6); color: #fff; border-color: transparent; border-radius: var(--amal-radius-md, 10px); }",
    ":scope :is(input, select, textarea) { border-color: var(--amal-color-border, #dce7f1) !important; }",
  ].join("\\n");
  return (imports.length ? imports.join("\\n") + "\\n" : "") +
    "@scope (" + scope + ") {\\n" + scopedRules + "\\n" + sharedVisualRules + "\\n}";
}
