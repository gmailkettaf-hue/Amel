import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import console from "node:console";

const manifestPath = resolve("apps/amal/dist/.vite/manifest.json");
if (!existsSync(manifestPath)) throw new Error("Unified AMAL build manifest is missing");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const loaderEntry = Object.entries(manifest).find(([key, value]) =>
  key.endsWith("workspace-loader.tsx") || value.src?.endsWith("workspace-loader.tsx"));
if (!loaderEntry) throw new Error("Unified workspace loader is absent from the build manifest");

const dynamicEntries = loaderEntry[1].dynamicImports ?? [];
const workspaces = ["customer", "artisan", "admin", "reels", "advertising", "community"];
for (const workspace of workspaces) {
  const entry = dynamicEntries.find(path => path.includes(`${workspace}/src/App`));
  if (!entry || !manifest[entry]?.isDynamicEntry || !manifest[entry]?.file) {
    throw new Error(`Workspace ${workspace} is not emitted as a lazy-loaded entry chunk`);
  }
}
const organizationEntry = dynamicEntries.find(path => path.includes("OrganizationWorkspace"));
if (!organizationEntry || !manifest[organizationEntry]?.isDynamicEntry) {
  throw new Error("Organization workspace is not emitted as a lazy-loaded entry chunk");
}
const filesOut = [...workspaces, "organization"].map(workspace => {
  const entry = workspace === "organization" ? organizationEntry :
    dynamicEntries.find(path => path.includes(`${workspace}/src/App`));
  return manifest[entry].file;
});
if (new Set(filesOut).size !== filesOut.length) {
  throw new Error("Workspace entry chunks are unexpectedly combined; lazy-loading boundary was lost");
}
console.log("PASS unified SPA lazy chunks:", filesOut.join(", "));
