import type { WorkspaceAppId } from "./UnifiedWorkspace";

const WORKSPACE_IDS: WorkspaceAppId[] = ["customer", "artisan", "admin", "organization", "reels", "advertising", "community"];

export function workspaceAppFromPath(pathname: string): WorkspaceAppId | null {
  const segment = pathname.split("/").filter(Boolean)[0];
  return WORKSPACE_IDS.includes(segment as WorkspaceAppId) ? segment as WorkspaceAppId : null;
}
