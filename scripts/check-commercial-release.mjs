import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { console } from "node:console";
const file = resolve("docs/commercial-release-approval.json");
const approval = JSON.parse(readFileSync(file, "utf8"));
const blockers = [];
const configErrors = [];
if (approval.schemaVersion !== 1) configErrors.push("unsupported approval schema");
if (approval.commercialReleaseApproved !== true) blockers.push("explicit commercialReleaseApproved=true is required");
if (!approval.approval?.approver || !approval.approval?.approvedAt || !approval.approval?.evidence) blockers.push("owner approval record is incomplete");
if (!Array.isArray(approval.gates) || approval.gates.length === 0) configErrors.push("release gates are missing");
if (configErrors.length) { console.error(configErrors.join("\\n")); process.exit(2); }
if (process.argv.includes("--check-config")) { console.log("Commercial release gate configuration valid; pending gates: " + approval.gates.filter(gate => gate.status !== "verified" || !gate.evidence?.trim()).length); process.exit(0); }
for (const gate of approval.gates || []) {
  if (gate.status !== "verified" || typeof gate.evidence !== "string" || !gate.evidence.trim()) blockers.push((gate.id || "unnamed gate") + ": not verified or missing evidence");
}
if (blockers.length) {
  console.error("AMAL COMMERCIAL RELEASE BLOCKED");
  for (const blocker of blockers) console.error("- " + blocker);
  process.exit(1);
}
console.log("AMAL COMMERCIAL RELEASE GATE PASSED");
