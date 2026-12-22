# Reels implementation plan

## Added in this branch
- Reels-owned content table and configurable one-active-free-Reel policy.
- Additive feed/read-model, likes/views, comments, publisher follows, and reporting tables.
- HTTP API for feed, details, comments, artisan draft/library, engagement, follows, reports, administrative publication review, report triage, and moderation audit retrieval.
- Backend registration and explicit table ownership.
- Current account status and current role membership checks for authenticated mutations.

## Added in moderation follow-up
- Protected admin report queue and status transitions (`pending` → `reviewing` → `resolved` / `dismissed`).
- Reels-owned moderation audit records with actor, prior/new status, optional note, and timestamp.
- Admin publication-review queue reads now go through the Reels repository.

## Remaining release blockers
1. Media ADR and real upload/file validation/processing/transcoding/thumbnails/storage/playback/deletion/retention. No provider is activated here.
2. Processing worker that moves validated assets through processing to pending_review.
3. Independent Reels frontend with vertical playback, upload, owner library, moderation, accessibility, responsive behavior, and E2E tests.
4. MCP interoperability testing against official clients, broader protocol edge cases, and any future mutation-tool idempotency contracts.
5. Media-linked moderation, content scanning, and moderation evidence; report triage endpoints and append-only review audit are implemented.
6. CI proof for D1 integration, typecheck, lint, architecture, coverage, and build.

## Release criteria
Not production-ready until blockers are closed and verified. Migrations remain additive and must be tested in isolated D1. No paid service or production change without explicit approval.

## Verification checkpoint
- Exact-head CI run `51108254836` (run 474) passed typecheck, lint, architecture validation, unit/integration tests, E2E, and all-workspace build.
- CI validates the current slice only; it does not close the media, MCP interoperability, or UX blockers below.

## Media-provider decision (Constitution 6.7)
- No paid video provider is used, connected, provisioned, or configured during current development.
- Reels media contracts must remain provider-neutral. Do not add provider-specific Stream/R2 bindings, SDKs, credentials, buckets, or upload URLs now.
- Provider selection, connection, paid resources, and activation are deferred until commercial launch and require an explicit cost approval.
- Until then, the app must clearly represent media upload/playback as unavailable. Tests may use isolated test doubles only; never expose test media as published playable content.


## MCP implementation follow-up
- Added stateless JSON-RPC Streamable HTTP endpoint at `/api/v1/mcp/reels` with initialize, ping, tools/list, tools/call, and initialized notification handling.
- Exposed Reels-owned feed/detail tools and authenticated artisan library/draft tools. Every operation calls Reels services; no database access is exposed to MCP clients.
- The initial MCP tool surface is read-only to avoid non-idempotent draft creation.
- Endpoint requires an Accounts bearer token; artisan tools recheck current active account, role and artisan profile.
- No MCP SDK dependency, paid media provider, storage binding, or deployment was added.
