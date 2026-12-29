#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { argv, exit } from "node:process";
import { error, log } from "node:console";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const approvalPath = resolve(root, "docs/commercial-release-approval.json");
const requiredGates = [
  "tenant_isolation",
  "enterprise_identity",
  "audit_export",
  "operations",
  "independent_security_and_legal_review",
  "firebase_live_auth",
  "repository_governance",
];

export function validateCommercialRelease(document) {
  const failures = [];
  if (document?.decision !== "APPROVED") failures.push("decision must be APPROVED");
  for (const gateName of requiredGates) {
    const gate = document?.gates?.[gateName];
    if (!gate || gate.status !== "verified") {
      failures.push(`${gateName}: status must be verified`);
      continue;
    }
    if (!Array.isArray(gate.evidence) || gate.evidence.length === 0 ||
        gate.evidence.some(item => typeof item !== "string" || item.trim().length === 0)) {
      failures.push(`${gateName}: at least one non-empty evidence reference is required`);
    }
  }
  const approval = document?.ownerApproval;
  if (approval?.approved !== true ||
      typeof approval.approvedBy !== "string" || !approval.approvedBy.trim() ||
      typeof approval.approvedAt !== "string" || !approval.approvedAt.trim() ||
      typeof approval.scope !== "string" || !approval.scope.trim()) {
    failures.push("ownerApproval must contain explicit approver, timestamp and approved scope");
  }
  return failures;
}

if (argv.includes("--self-test")) {
  const complete = {
    decision:"APPROVED",
    gates:Object.fromEntries(requiredGates.map(name=>[name,{status:"verified",evidence:["https://example.invalid/evidence"]}])),
    ownerApproval:{approved:true,approvedBy:"Test Owner",approvedAt:"2026-12-29T00:00:00Z",scope:"Test only"},
  };
  if (validateCommercialRelease(complete).length !== 0) {
    throw new Error("Commercial release gate self-test rejected a complete fixture");
  }
  if (validateCommercialRelease({...complete, gates:{...complete.gates, tenant_isolation:{status:"blocked",evidence:[]}}}).length === 0) {
    throw new Error("Commercial release gate self-test accepted a blocked tenant-isolation gate");
  }
  if (validateCommercialRelease({...complete, ownerApproval:{approved:false}}).length === 0) {
    throw new Error("Commercial release gate self-test accepted missing owner approval");
  }
  log("Commercial release gate self-test passed (complete, blocked and unapproved cases).");
} else {
  const document = JSON.parse(await readFile(approvalPath, "utf8"));
  const failures = validateCommercialRelease(document);
  if (failures.length) {
    error("::error::AMAL production release is BLOCKED.");
    for (const failure of failures) error(` - ${failure}`);
    exit(1);
  }
  log("AMAL commercial release approval is complete.");
}
