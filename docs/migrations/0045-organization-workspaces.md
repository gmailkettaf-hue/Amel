# Migration 0045 — organization work orders and invoices

## Change
Adds organization-scoped work orders, comments, invoices and invoice lines, tenant-aware unique constraints, indexes, assignment membership checks, and financial immutability/status triggers. Once an invoice is issued or void, its lines, due date, creator and financial values are immutable.

## Rollout
- Apply after migrations 0042–0044.
- Rehearse organization A/B isolation, assignment validation, member removal/suspension, invoice calculations, status transitions, and immutable issued invoices on disposable D1.
- Do not route existing consumer marketplace requests or quotes into these tables without an explicit product/data migration decision.
- Verify backups and restore procedure before staging rollout.

## Rollback / recovery
The safe rollback is to disable the organization workspace routes and revert the Worker code while retaining all records. Never delete issued/void invoices or their lines to roll back an application release. Draft data may be retained or exported according to the organization retention policy. Any manual schema reset requires a verified backup, proof that the tables contain no customer data, and explicit approval.

## Data and compatibility
All new business records carry organization scope. Existing marketplace requests, quotes, messages, profiles and media remain outside this tenant boundary.
