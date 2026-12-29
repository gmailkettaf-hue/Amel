# Amal staging deployment evidence — 2026-12-29

## Release scope

This is a staging-only verification of the enterprise workspace foundation. It is not production approval and does not establish full enterprise readiness.

## Verified repository changes

- PR #114 merged: launch hardening, request IDs, shared audit ledger and related controls.
- PR #123 merged: organization tenancy foundation, OIDC Authorization Code + PKCE code (providers disabled by default), organization audit chain, work orders, invoices, tenant classification and migrations 0042–0046.
- PR #124 merged: lazy-loaded organization workspace inside Amal Core with organization creation, member administration, work orders and invoice lifecycle UI.
- PR #127 merged: staging-only CORS allowlist entry for the Core preview alias.

The merged backend and Core UI changes passed AMAL CI and CodeQL. Playwright E2E includes a mocked organization workspace flow; it does not replace real-account acceptance testing.

## D1 staging

- Staging database: `amal-staging`.
- Pre-deployment Time Travel bookmark was recorded before the first schema change.
- Migrations `0041_audit_events.sql` through `0046_organization_single_owner.sql` are present in the staging `d1_migrations` ledger.
- `PRAGMA foreign_key_check` returned no violations after application.
- The new organization/audit tables were empty immediately after migration; no marketplace data was moved.
- The staging workflow exported and encrypted the main staging D1 backup and the independent Community staging D1 backup before deploying. The latest encrypted main staging backup artifact is `amal-staging-d1-backups-predeploy-52487014245` (the earlier artifact from run 52485353743 is also retained).

## Worker deployment

- Staging workflow run: [52487014245](https://github.com/gmailkettaf-hue/Amel/actions/runs/52487014245) — success. This run includes the latest multi-organization UI promotion.
- Deployed `amal-backend-staging` and `amal-community-backend-staging`.
- Workflow smoke checks passed for Worker health, API root, anonymous auth rejection, invalid Firebase token rejection and Community auth delegation.
- Community backend and D1 remain separate from the main Amal backend and D1.

## Core preview

- Latest Pages preview deployment: `05c844dc-344c-4ee4-99ec-508fec8eeb58` — success; it includes the multiple-organization creation action. Earlier preview deployment `84d7d0fa-3968-41a5-a265-a00872d146bf` also succeeded.
- Preview URL: https://staging-deploy.amal-core.pages.dev/organization/
- Branch: `staging-deploy`; latest commit: `d4df768e918f412c7e72909c128a20063bdcfe62`.
- Preview `VITE_API_BASE_URL` points to the staging Worker, not production.
- Staging Worker CORS explicitly allows `https://staging-deploy.amal-core.pages.dev`.
- The deployment was verified through Cloudflare Pages build/deploy stages and logs. The browser content itself was not independently inspected by the web viewer; real-user UAT remains open. Pages build-watch patterns were corrected, preview builds remain enabled, and automatic production Pages deployments are disabled until the backend production release is approved.

## Production isolation

- Production D1 remains at migration `0040_advertising_admin_activation.sql`; migrations 0041–0046 were not applied to production.
- Production Worker was not deployed or modified by the staging workflow.
- Production Pages was not promoted to the new Core build.
- No paid services were enabled.

## Remaining enterprise blockers

1. End-to-end tenant isolation is not complete for existing marketplace profiles, requests, quotes, messages, notifications, search, exports, caches, media, outbox consumers and scheduled jobs.
2. No live enterprise OIDC provider has been configured or tested; OIDC remains disabled by default.
3. The D1 audit chain is not an independently immutable archive; separately controlled export and retention remain outstanding.
4. SLOs, alerts, on-call ownership, incident runbooks and restore/rollback drills need operational evidence.
5. Independent penetration/security review, real-device UAT, load/p95/p99 testing and qualified Algerian legal review remain outstanding.
6. Branch protection and mandatory production approvals must be configured and verified.

**Decision: Enterprise production readiness remains BLOCKED.** Staging is prepared for controlled acceptance testing; production release is not approved.
