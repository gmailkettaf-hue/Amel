# Migration 0046 — single active organization owner

## Change
Adds a partial unique index allowing at most one active `owner` membership per organization. Ownership transfer must demote the current owner before promoting the next active member.

## Rollout
- Apply after migration 0042 has created organization memberships.
- Before applying to a non-empty database, run a duplicate-owner detection query and resolve any anomalies through a reviewed, audited ownership transfer.
- Verify the owner-transfer route and duplicate-owner rejection test on disposable D1.

## Rollback / recovery
Do not remove this invariant as a routine application rollback. Revert application code while retaining the index. If an emergency repair requires index removal, stop organization writes, preserve a verified backup and audit export, document the incident, and obtain explicit approval. Recreate the invariant before re-enabling organization administration.

## Data and compatibility
No rows are changed by this index. Existing organizations with more than one active owner will cause migration failure and must be remediated before applying it.
