import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";

const root = process.cwd();
const backend = join(root, "apps/backend/src");
const shared = join(root, "shared");
const modulesRoot = join(backend, "modules");
const ownership = JSON.parse(readFileSync(join(root, "scripts/table-ownership.json"), "utf8")) as Record<string, string>;
const failures: string[] = [];

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

function posix(path: string): string {
  return path.split(sep).join("/");
}

const backendFiles = walk(backend);
const sourceFiles = [...backendFiles, ...walk(shared)];
for (const file of sourceFiles) {
  const source = readFileSync(file, "utf8");
  const rel = posix(relative(root, file));
  const backendRel = posix(relative(backend, file));
  const imports = [...source.matchAll(/(?:from\s*|import\s*\()\s*["']([^"']+)["']/g)].map(match => match[1]);

  if (file.startsWith(backend)) {
    for (const specifier of imports) {
      const moduleImport = specifier.match(/^(?:\.\.\/)+modules\/([^/]+)\/(.+)$/);
      if (moduleImport && moduleImport[2] !== "index" && !moduleImport[2].startsWith("index.")) {
        failures.push(`${backendRel}: cross-module import must use modules/${moduleImport[1]}/index.ts`);
      }
    }

    const authIndex = source.indexOf("requireAuth(");
    const roleIndex = source.indexOf("requireRole(");
    const permissionIndex = source.indexOf("requirePermission(");
    const validationIndex = source.indexOf("validateInput(");
    if (roleIndex >= 0 && (authIndex < 0 || authIndex > roleIndex)) {
      failures.push(`${backendRel}: requireAuth must precede requireRole`);
    }
    if (permissionIndex >= 0 && (authIndex < 0 || authIndex > permissionIndex || (roleIndex >= 0 && roleIndex > permissionIndex))) {
      failures.push(`${backendRel}: auth guards must follow requireAuth -> requireRole -> requirePermission`);
    }
    if (validationIndex >= 0 && ((authIndex >= 0 && authIndex > validationIndex) || (roleIndex >= 0 && roleIndex > validationIndex) || (permissionIndex >= 0 && permissionIndex > validationIndex))) {
      failures.push(`${backendRel}: validateInput must follow authentication guards`);
    }

    for (const [table, owner] of Object.entries(ownership)) {
      if (owner !== "shared" && !backendRel.startsWith(`modules/${owner}/`) &&
          new RegExp(`\\b(?:FROM|JOIN|INTO|UPDATE|TABLE)\\s+${table}\\b`, "i").test(source)) {
        failures.push(`${backendRel}: SQL access to ${table} owned by ${owner}`);
      }
    }

    if (!backendRel.endsWith(".test.ts") && /\bINSERT\s+(?:OR\s+\w+\s+)?INTO\s+_outbox\b/i.test(source)) {
      failures.push(`${backendRel}: use publishOutbox from @amal/events; direct _outbox inserts are forbidden`);
    }
    if (!backendRel.endsWith(".test.ts") && /\b(?:\w+\.)?batch\s*\(/.test(source) &&
        !backendRel.endsWith("maintenance.ts") &&
        !/modules\/[^/]+\/(?:repositories|services)\//.test(backendRel)) {
      failures.push(`${backendRel}: db.batch is restricted to execution/repository layers`);
    }
  } else if (!rel.endsWith("shared/events/src/index.ts") &&
      /\bINSERT\s+(?:OR\s+\w+\s+)?INTO\s+_outbox\b/i.test(source)) {
    failures.push(`${rel}: direct _outbox inserts are forbidden outside shared/events`);
  }
}

if (existsSync(modulesRoot)) {
  for (const entry of readdirSync(modulesRoot, { withFileTypes: true }).filter(item => item.isDirectory())) {
    const modulePath = join(modulesRoot, entry.name);
    if (!existsSync(join(modulePath, "module.md"))) {
      failures.push(`apps/backend/src/modules/${entry.name}: missing module.md`);
    }
    if (!existsSync(join(modulePath, "index.ts"))) {
      failures.push(`apps/backend/src/modules/${entry.name}: missing public index.ts`);
    }
  }
}

if (failures.length) {
  console.error("Architecture validation failed:\n" + failures.map(x => `- ${x}`).join("\n"));
  process.exit(1);
}
console.log("Architecture validation passed.");
