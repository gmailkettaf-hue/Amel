import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.cwd();
const backend = join(root, "apps/backend/src");
const ownership = JSON.parse(readFileSync(join(root, "scripts/table-ownership.json"), "utf8")) as Record<string, string>;
const failures: string[] = [];

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

const sourceFiles = walk(backend);
for (const file of sourceFiles) {
  const source = readFileSync(file, "utf8");
  const rel = relative(backend, file).replaceAll("\\", "/");
  const imports = [...source.matchAll(/from\s+["']([^"']+)["']/g)].map(match => match[1]);
  for (const specifier of imports) {
    const moduleImport = specifier.match(/^\.\.\/modules\/([^/]+)\/(.+)$/);
    if (moduleImport && moduleImport[2] !== "index" && !moduleImport[2].startsWith("index.")) {
      failures.push(`${rel}: cross-module import must use modules/${moduleImport[1]}/index.ts`);
    }
  }
  const guarded = source.includes("requireRole") || source.includes("requirePermission");
  if (guarded && source.indexOf("requireAuth") > source.indexOf("requireRole") && source.includes("requireRole")) {
    failures.push(`${rel}: requireAuth must precede requireRole`);
  }
  if (guarded && source.includes("requirePermission") && source.indexOf("requireAuth") > source.indexOf("requirePermission")) {
    failures.push(`${rel}: requireAuth must precede requirePermission`);
  }
  for (const [table, owner] of Object.entries(ownership)) {
    if (owner !== "shared" && !rel.startsWith(`modules/${owner}/`) && new RegExp(`\\b(?:FROM|JOIN|INTO|UPDATE|TABLE)\\s+${table}\\b`, "i").test(source)) {
      failures.push(`${rel}: SQL access to ${table} owned by ${owner}`);
    }
  }
}
for (const moduleDir of walk(join(backend, "modules")).filter(path => path.endsWith("index.ts"))) {
  const dir = moduleDir.slice(0, moduleDir.lastIndexOf("/"));
  if (!existsSync(join(dir, "module.md"))) failures.push(`${relative(backend, dir)}: missing module.md`);
}

if (failures.length) {
  console.error("Architecture validation failed:\n" + failures.map(x => `- ${x}`).join("\n"));
  process.exit(1);
}
console.log("Architecture validation passed.");
