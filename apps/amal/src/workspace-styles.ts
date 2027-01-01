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
  return (imports.length ? imports.join("\n") + "\n" : "") + "@scope (" + scope + ") {\n" + scopedRules + "\n}";
}
