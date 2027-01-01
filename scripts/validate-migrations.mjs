import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import console from "node:console";

const root = process.cwd();
const migrationsDir = join(root, "apps/backend/migrations");
const docsDir = join(root, "docs/migrations");
const failures = [];
for (const name of readdirSync(migrationsDir).filter(value => {
  const version = Number(value.match(/^(\d+)_.*\.sql$/)?.[1]);
  return Number.isSafeInteger(version) && version >= 41;
}).sort()) {
  const sql = readFileSync(join(migrationsDir, name), "utf8");
  if (/\bDROP\s+(?:TABLE|COLUMN|INDEX)\b|\bALTER\s+TABLE\b[\s\S]*?\bDROP\s+COLUMN\b/i.test(sql)) {
    failures.push(name + ": new migrations must be additive; use expand-then-contract");
  }
  const docName = name.replace(/^([0-9]+)_(.*)\.sql$/, (_, version, slug) => version + "-" + slug.replaceAll("_", "-") + ".md");
  if (!existsSync(join(docsDir, docName))) failures.push(name + ": missing rollback documentation docs/migrations/" + docName);
}
if (failures.length) {
  for (const failure of failures) console.error("::error::" + failure);
  process.exit(1);
}
console.log("Additive migration policy and rollback documentation verified.");
