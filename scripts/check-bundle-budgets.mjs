import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import process from "node:process";
import console from "node:console";
import { gzipSync } from "node:zlib";

const root = process.cwd();
const apps = ["core", "amal", "customer", "artisan", "admin", "reels", "advertising", "community"];
const budgetBytes = 512 * 1024;
const workerBudgetBytes = 1024 * 1024;
let failed = false;

function walk(directory) {
  return readdirSync(directory).flatMap(name => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

for (const app of apps) {
  const assets = join(root, "apps", app, "dist", "assets");
  if (!existsSync(assets)) {
    console.error("::error::Missing build assets for " + app + " at " + relative(root, assets));
    failed = true;
    continue;
  }
  const files = walk(assets).filter(path => path.endsWith(".js"));
  if (files.length === 0) { console.error("::error::No JavaScript assets found for " + app); failed = true; continue; }
  const bytes = files.reduce((sum, path) => sum + gzipSync(readFileSync(path)).byteLength, 0);
  const kb = (bytes / 1024).toFixed(1);
  console.log(app + ": " + kb + " KiB gzip JavaScript across " + files.length + " chunks (budget " + (budgetBytes / 1024) + " KiB)");
  if (bytes > budgetBytes) {
    console.error("::error::" + app + " exceeds its gzip JavaScript budget");
    failed = true;
  }
}

const workers = [
  ["backend-default", "apps/backend/dist"],
  ["backend-staging", "apps/backend/dist-staging"],
  ["backend-production", "apps/backend/dist-production"],
  ["community-backend", "apps/community-backend/dist"],
];
for (const [name, directory] of workers) {
  const output = join(root, directory);
  if (!existsSync(output)) {
    console.error("::error::Missing dry-run Worker bundle for " + name);
    failed = true;
    continue;
  }
  const files = walk(output).filter(path => path.endsWith(".js"));
  if (files.length === 0) { console.error("::error::No JavaScript bundle found for " + name); failed = true; continue; }
  const bytes = files.reduce((sum, path) => sum + gzipSync(readFileSync(path)).byteLength, 0);
  const kb = (bytes / 1024).toFixed(1);
  console.log(name + ": " + kb + " KiB gzip JavaScript across " + files.length + " chunks (budget " + (workerBudgetBytes / 1024) + " KiB)");
  if (bytes > workerBudgetBytes) {
    console.error("::error::" + name + " exceeds its gzip JavaScript budget");
    failed = true;
  }
}
if (failed) process.exit(1);
