#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { argv, exit } from "node:process";
import { error, log } from "node:console";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const approvalPath = resolve(root, "docs/commercial-release-approval.json");

const marketplaceRequiredGates = [
  "operations",
  "independent_security_and_legal_review",
  "firebase_live_auth",
  "repository_governance",
  "marketplace_abuse_controls",
  "marketplace_media_and_reels",
  "marketplace_pwa",
  "marketplace_user_acceptance",
];
const enterpriseOnlyGates = [
  "tenant_isolation",
  "enterprise_identity",
  "audit_export",
];
const enterpriseRequiredGates = [
  ...marketplaceRequiredGates,
  ...enterpriseOnlyGates,
];

function validateApproval(approval, label, failures) {
  if (approval?.approved !== true ||
      typeof approval.approvedBy !== "string" || !approval.approvedBy.trim() ||
      typeof approval.approvedAt !== "string" || !approval.approvedAt.trim() ||
      typeof approval.scope !== "string" || !approval.scope.trim()) {
    failures.push(`${label} must contain explicit approver, timestamp and approved scope`);
  }
}

export function validateCommercialRelease(document, profile = "marketplace") {
  const failures = [];
  if (profile !== "marketplace" && profile !== "enterprise") {
    return [`unsupported release profile: ${profile}`];
  }

  const marketplace = profile === "marketplace";
  const requiredGates = marketplace ? marketplaceRequiredGates : enterpriseRequiredGates;
  const decision = marketplace
    ? document?.marketplaceRelease?.decision
    : document?.decision;
  const approval = marketplace
    ? document?.marketplaceRelease?.ownerApproval
    : document?.ownerApproval;

  if (decision !== "APPROVED") {
    failures.push(`${profile} release decision must be APPROVED`);
  }

  for (const gateName of requiredGates) {
    const gate = document?.gates?.[gateName];
    if (!gate || gate.status !== "verified") {
      failures.push(`${gateName}: status must be verified for ${profile} release`);
      continue;
    }
    if (!Array.isArray(gate.evidence) || gate.evidence.length === 0 ||
        gate.evidence.some(item => typeof item !== "string" || item.trim().length === 0)) {
      failures.push(`${gateName}: at least one non-empty evidence reference is required`);
    }
  }

  validateApproval(approval, `${profile} ownerApproval`, failures);
  return failures;
}

if (argv.includes("--self-test")) {
  const allGates = [...marketplaceRequiredGates, ...enterpriseOnlyGates];
  const verifiedGates = Object.fromEntries(
    allGates.map(name => [name, { status: "verified", evidence: ["https://example.invalid/evidence"] }]),
  );
  const ownerApproval = {
    approved: true,
    approvedBy: "Test Owner",
    approvedAt: "2026-12-29T00:00:00Z",
    scope: "Test only",
  };
  const complete = {
    decision: "APPROVED",
    gates: verifiedGates,
    ownerApproval,
    marketplaceRelease: { decision: "APPROVED", ownerApproval },
  };

  if (validateCommercialRelease(complete, "marketplace").length !== 0) {
    throw new Error("Marketplace release gate self-test rejected a complete marketplace fixture");
  }
  if (validateCommercialRelease(complete, "enterprise").length !== 0) {
    throw new Error("Enterprise release gate self-test rejected a complete enterprise fixture");
  }

  const marketplaceOnly = {
    marketplaceRelease: { decision: "APPROVED", ownerApproval },
    gates: Object.fromEntries(
      marketplaceRequiredGates.map(name => [name, verifiedGates[name]]),
    ),
  };
  if (validateCommercialRelease(marketplaceOnly, "marketplace").length !== 0) {
    throw new Error("Marketplace profile incorrectly required enterprise-only gates");
  }
  if (validateCommercialRelease(marketplaceOnly, "enterprise").length === 0) {
    throw new Error("Enterprise profile accepted missing enterprise-only gates");
  }
  if (validateCommercialRelease({
    ...marketplaceOnly,
    gates: {
      ...marketplaceOnly.gates,
      marketplace_media_and_reels: { status: "blocked", evidence: [] },
    },
  }, "marketplace").length === 0) {
    throw new Error("Marketplace profile accepted a blocked marketplace readiness gate");
  }
  if (validateCommercialRelease({
    ...marketplaceOnly,
    marketplaceRelease: { decision: "APPROVED", ownerApproval: { approved: false } },
  }, "marketplace").length === 0) {
    throw new Error("Marketplace profile accepted missing owner approval");
  }

  log("Commercial release profile self-test passed (marketplace, enterprise, blocked gates and owner approval).");
} else {
  const profileIndex = argv.indexOf("--profile");
  const profile = profileIndex >= 0 ? argv[profileIndex + 1] : "marketplace";
  const document = JSON.parse(await readFile(approvalPath, "utf8"));
  const failures = validateCommercialRelease(document, profile);
  if (failures.length) {
    error(`::error::AMAL ${profile} production release is BLOCKED.`);
    for (const failure of failures) error(` - ${failure}`);
    exit(1);
  }
  log(`AMAL ${profile} release approval is complete.`);
}
