import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { crossModuleInternalImport } from "./module-boundaries";
import * as ts from "typescript";
import { validateFrontendArchitecture } from "./validate-architecture-frontend";

const root = process.cwd();
const backend = join(root, "apps/backend/src");
const shared = join(root, "shared");
const modulesRoot = join(backend, "modules");
const ownership = JSON.parse(readFileSync(join(root, "scripts/table-ownership.json"), "utf8")) as Record<string, string>;
const tableAccessExceptions = JSON.parse(readFileSync(join(root, "scripts/table-access-exceptions.json"), "utf8")) as Record<string, Record<string, string>>;
const failures: string[] = [];

const tenantClassification = JSON.parse(readFileSync(join(root, "scripts/tenant-data-classification.json"), "utf8")) as Record<string, string>;
const allowedTenantClasses = new Set([
  "tenant-owned",
  "account-global",
  "platform-global",
  "shared-infrastructure",
  "marketplace-not-tenant-isolated",
]);
for (const table of Object.keys(ownership)) {
  if (!tenantClassification[table]) failures.push(`table ${table} is missing tenant-data classification`);
}
for (const table of Object.keys(tenantClassification)) {
  if (!ownership[table]) failures.push(`tenant-data classification references unknown table ${table}`);
  if (!allowedTenantClasses.has(tenantClassification[table])) {
    failures.push(`table ${table} has invalid tenant-data classification ${tenantClassification[table]}`);
  }
  if (tenantClassification[table] === "tenant-owned" &&
      (ownership[table] !== "organizations" || (table !== "organizations" && !table.startsWith("organization_")))) {
    failures.push(`tenant-owned table ${table} must be owned by the organizations module and use the organization_ namespace`);
  }
}

for (const [file, tables] of Object.entries(tableAccessExceptions)) {
  const absolutePath = join(backend, file);
  if (!existsSync(absolutePath)) failures.push(`table-access exception references missing file ${file}`);
  for (const [table, rationale] of Object.entries(tables)) {
    if (!ownership[table]) failures.push(`table-access exception references unknown table ${table}`);
    if (typeof rationale !== "string" || rationale.trim().length < 20) {
      failures.push(`table-access exception for ${file}:${table} requires a specific rationale`);
    }
    if (existsSync(absolutePath) && !new RegExp(`\\b(?:FROM|JOIN|INTO|UPDATE|TABLE)\\s+${table}\\b`, "i").test(readFileSync(absolutePath, "utf8"))) {
      failures.push(`stale table-access exception for ${file}:${table}`);
    }
  }
}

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
      const targetModule = crossModuleInternalImport(file, specifier, modulesRoot);
      if (targetModule) failures.push(`${backendRel}: cross-module import into modules/${targetModule} must use its public index.ts`);
    }

    const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    const variableInitializers = new Map<string, ts.Expression>();
    function collectVariableInitializers(node: ts.Node): void {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
        variableInitializers.set(node.name.text, node.initializer);
      }
      ts.forEachChild(node, collectVariableInitializers);
    }
    collectVariableInitializers(sourceFile);

    function unwrapExpression(expression: ts.Expression): ts.Expression {
      while (ts.isParenthesizedExpression(expression) || ts.isAsExpression(expression) ||
             ts.isTypeAssertionExpression(expression) || ts.isNonNullExpression(expression)) {
        expression = expression.expression;
      }
      return expression;
    }

    function middlewareKind(expression: ts.Expression, seen = new Set<string>()): string | null {
      const current = unwrapExpression(expression);
      if (ts.isCallExpression(current) && ts.isPropertyAccessExpression(current.expression)) {
        const name = current.expression.name.text;
        if (["requireAuth", "requireRole", "requirePermission"].includes(name)) return name;
        return null;
      }
      if (ts.isIdentifier(current) && !seen.has(current.text)) {
        const initializer = variableInitializers.get(current.text);
        if (initializer) {
          seen.add(current.text);
          return middlewareKind(initializer, seen);
        }
      }
      return null;
    }

    function checkRouteGuards(node: ts.Node): void {
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
          ["get", "post", "put", "patch", "delete"].includes(node.expression.name.text)) {
        const middleware = node.arguments.slice(1, -1);
        const kinds = middleware.map(argument => middlewareKind(argument));
        const authIndex = kinds.indexOf("requireAuth");
        const roleIndex = kinds.indexOf("requireRole");
        const permissionIndex = kinds.indexOf("requirePermission");
        const validationIndex = middleware.findIndex(argument => {
          const current = unwrapExpression(argument);
          return ts.isCallExpression(current) &&
            ((ts.isIdentifier(current.expression) && current.expression.text === "validateInput") ||
             (ts.isPropertyAccessExpression(current.expression) && current.expression.name.text === "validateInput"));
        });
        const protectedRoute = authIndex >= 0 || roleIndex >= 0 || permissionIndex >= 0;

        if (protectedRoute) {
          if (authIndex < 0 || roleIndex < 0 || permissionIndex < 0 || validationIndex < 0) {
            failures.push(`${backendRel}: protected route must include all four guards (aliases are resolved)`);
          } else if (!(authIndex < roleIndex && roleIndex < permissionIndex && permissionIndex < validationIndex)) {
            failures.push(`${backendRel}: protected route guards must follow requireAuth -> requireRole -> requirePermission -> validateInput`);
          }
        }
      }
      ts.forEachChild(node, checkRouteGuards);
    }
    checkRouteGuards(sourceFile);

    for (const [table, owner] of Object.entries(ownership)) {
      if (!backendRel.endsWith(".test.ts") && !backendRel.endsWith(".spec.ts") &&
          owner !== "shared" && !backendRel.startsWith(`modules/${owner}/`) &&
          !tableAccessExceptions[backendRel]?.[table] &&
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


validateFrontendArchitecture(root, shared, failures, posix);

if (failures.length) {
  console.error("Architecture validation failed:\n" + failures.map(x => `- ${x}`).join("\n"));
  process.exit(1);
}
console.log("Architecture validation passed.");
