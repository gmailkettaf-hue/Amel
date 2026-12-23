import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const file = resolve("docs/commercial-release-approval.json");
const approval = JSON.parse(readFileSync(file, "utf8"));
const blockers = [];
if (approval.schemaVersion !== 1) blockers.push("unsupported approval schema");
if (approval.commercialReleaseApproved !== true) blockers.push("explicit commercialReleaseApproved=true is required");
if (!approval.approval?.approver || !approval.approval?.approvedAt || !approval.approval?.evidence) blockers.push("owner approval record is incomplete");
if (!Array.isArray(approval.gates) || approval.gates.length === 0) blockers.push("release gates are missing");
for (const gate of approval.gates || []) {
  if (gate.status !== "verified" || typeof gate.evidence !== "string" || !gate.evidence.trim()) blockers.push((gate.id || "unnamed gate") + ": not verified or missing evidence");
}
if (blockers.length) {
  console.error("AMAL COMMERCIAL RELEASE BLOCKED");
  for (const blocker of blockers) console.error("- " + blocker);
  process.exit(1);
}
console.log("AMAL COMMERCIAL RELEASE GATE PASSED");
