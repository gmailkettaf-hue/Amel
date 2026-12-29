# Migration 0043 — organization audit-chain integrity

## Change
Adds the hash-chain advancement and validation triggers and protects audit heads against deletion or unauthorized sequence/hash changes. The triggers reject events that do not extend the current head.

## Rollout
- Apply after migration 0042.
- Rehearse concurrent audit writes, append-only enforcement, and full chain verification against disposable D1.
- Confirm the application writes audit events through the organization audit service before enabling organization workspace mutations.

## Rollback / recovery
Keep these integrity triggers enabled during normal operation. If application rollback is required, revert the Worker code but retain the triggers and audit data. Do not remove triggers or rewrite the head as a routine rollback. If a trigger blocks legitimate recovery, stop writes, preserve a D1 backup and export, investigate the exact chain state, and use a separately reviewed repair procedure with an independently recorded incident approval.

## Data and compatibility
No existing marketplace rows are changed. The chain is not protected from a privileged database administrator; separately controlled immutable export remains a release requirement.
