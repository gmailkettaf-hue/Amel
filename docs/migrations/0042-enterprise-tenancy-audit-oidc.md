# Migration 0042 — organization tenancy and audit foundation

## Change
Creates organization roots, active memberships, disabled-by-default OIDC provider metadata, global external identity links, and the organization audit head/event tables. The audit head is initialized when an organization is created. Audit event rows are append-only.

## Rollout
- Confirm a verified D1 backup and record its identifier before applying.
- Apply only to a disposable D1 database first; run the backend migration tests and `PRAGMA foreign_key_check`.
- Do not enable organization routes or accept private enterprise data until the application and all dependent migrations are deployed together.
- OIDC providers remain disabled; do not configure or activate a provider as part of this migration.

## Rollback / recovery
This migration is additive. The safe application rollback is to revert the Worker code and leave the new schema in place. Do not automatically drop organizations, memberships, external identities or audit tables after data has been written. If a never-used environment must be reset, first verify that every new table is empty, take a fresh backup, obtain explicit release approval, and perform a separately reviewed manual reset. Audit history must be retained and exported before any destructive maintenance.

## Data and compatibility
Existing marketplace tables are not altered or backfilled. This migration alone does not make the marketplace multi-tenant. The organization audit hash chain is tamper-evident in D1, not an independent immutable archive.
