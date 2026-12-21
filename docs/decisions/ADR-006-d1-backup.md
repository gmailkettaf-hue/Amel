# ADR-006: D1 Backup and Recovery

- Status: Accepted for MVP; staging remains blocked until the remote database and credentials are provisioned.
- Date: 2026-12-21
- Scope: Cloudflare D1 only. R2 remains deferred and is not enabled by this decision.

## Decision

1. Use Cloudflare D1 Time Travel as the primary point-in-time recovery mechanism. It is always enabled for supported production-storage D1 databases; retention is 7 days on Workers Free and 30 days on Workers Paid.
2. Before staging is enabled, provision a D1 database on the production storage subsystem and verify it with `wrangler d1 info`. A database reporting the legacy `alpha` storage version is not eligible for this recovery design.
3. Before every remote migration batch and before each staging release, create an independent SQL export using `wrangler d1 export <database-name> --remote --output <file>`. Encrypt the export before it leaves the operator/CI workspace. Do not upload plaintext database exports to the public GitHub repository or its artifacts.
4. Store the encryption key only in the CI secret store. Retain encrypted exports for 30 days. Restore drills must be performed against a disposable database, never by experimenting on the live database.
5. Production restore is a manual, two-person-reviewed operation. Capture the current bookmark first, verify the target timestamp/bookmark, announce the write interruption, restore, run migration and integrity checks, and retain the pre-restore bookmark for rollback.

## Operational commands

- Inspect recovery point: `wrangler d1 time-travel info <database-name>`
- Export: `wrangler d1 export <database-name> --remote --output ./backup.sql`
- Restore only after approval: `wrangler d1 time-travel restore <database-name> --bookmark <bookmark>`

## Consequences

- No R2 bucket, object binding, or storage cost is introduced.
- Time Travel retention is plan-dependent and is not a substitute for the independent encrypted export.
- Staging cannot be deployed while `wrangler.toml` still contains the placeholder database UUID or while the Cloudflare account, D1 database, and CI secrets are absent.
