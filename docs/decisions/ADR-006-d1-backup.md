# ADR-006: D1 Backup and Recovery

- Status: Accepted for MVP; remote staging and production D1 databases and migrations are provisioned. Deployment remains blocked until the independent export restore drill is verified and deployment credentials are configured.
- Date: 2026-12-21
- Scope: Cloudflare D1 only. R2 remains deferred and is not enabled by this decision.

## Decision

1. Use Cloudflare D1 Time Travel as the primary point-in-time recovery mechanism. It is always enabled for supported production-storage D1 databases; retention is 7 days on Workers Free and 30 days on Workers Paid.
2. Before staging is enabled, verify the provisioned remote D1 database with `wrangler d1 info`. A database reporting the legacy `alpha` storage version is not eligible for this recovery design. The staging and production databases have been provisioned and their migration history verified; the restore rehearsal remains outstanding.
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
- Staging and production use separate real D1 UUIDs in `apps/backend/wrangler.toml`; the local development placeholder is isolated to the base environment. Deployment remains blocked until the Cloudflare API token and environment JWT secret are configured in GitHub, and a second-person restore rehearsal is complete.
