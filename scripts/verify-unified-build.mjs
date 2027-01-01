import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import console from "node:console";

const manifestPath = resolve("apps/amal/dist/.vite/manifest.json");
if (!existsSync(manifestPath)) throw new Error("Unified AMAL build manifest is missing");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const entries = Object.entries(manifest);
const workspaces = ["customer", "artisan", "admin", "reels", "advertising", "community"];

function findDynamicEntry(fragment, label) {
  const match = entries.find(([key, entry]) =>
    key.replaceAll("\\", "/").includes(fragment) && entry.isDynamicEntry && typeof entry.file === "string");
  if (!match) throw new Error("Workspace " + label + " is not emitted as a lazy-loaded entry chunk");
  return match;
}

const workspaceEntries = workspaces.map(workspace =>
  findDynamicEntry(workspace + "/src/App", workspace));
const organizationEntry = findDynamicEntry("OrganizationWorkspace", "organization");
const chunks = [...workspaceEntries, organizationEntry].map(([, entry]) => entry.file);

if (new Set(chunks).size !== chunks.length) {
  throw new Error("Workspace entry chunks are unexpectedly combined; lazy-loading boundary was lost");
}
const shellEntry = entries.find(([key, entry]) => key === "index.html" && entry.isEntry);
if (!shellEntry) throw new Error("Unified AMAL HTML entry is missing from the build manifest");
console.log("PASS unified SPA lazy chunks:", chunks.join(", "));
