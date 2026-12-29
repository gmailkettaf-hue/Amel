# Migration 0041 — append-only audit events

## Forward change

Adds the audit_events table, lookup indexes, and SQLite triggers that reject UPDATE and DELETE. It does not alter existing tables and does not add a tenant model or hash-chain claim.

## Rollback

Only perform against an isolated database during development/test. Dropping this table permanently discards its audit history:

    DROP TRIGGER IF EXISTS trg_audit_events_no_update;
    DROP TRIGGER IF EXISTS trg_audit_events_no_delete;
    DROP INDEX IF EXISTS idx_audit_events_actor_created;
    DROP INDEX IF EXISTS idx_audit_events_target_created;
    DROP INDEX IF EXISTS idx_audit_events_action_created;
    DROP TABLE IF EXISTS audit_events;

There is no production rollback or production migration authorized by this change. If this migration has been applied to a real environment, preserve/export the audit history and obtain owner approval before any destructive rollback.
