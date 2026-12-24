# Email/Password Registration — Safe Migration Assessment

**Target:** Amel, `main` only  
**Status:** IMPLEMENTATION BLOCKED — schema migration design and isolated verification required  
**Scope:** Add Mona-approved email/password registration and recovery without SMS while preserving existing Amel phone/OTP accounts.

## Verified current source state

- `apps/backend/migrations/0003_accounts.sql` creates `users.phone TEXT NOT NULL UNIQUE`.
- The same migration creates `user_credentials`, `sessions`, `user_roles`, `verification_tokens`, `login_attempts`, and `user_blocks`, with multiple foreign-key relationships to `users`.
- `apps/backend/migrations/0019_user_email.sql` adds nullable `users.email` and a unique partial index for non-null email values.
- `shared/schemas/src/accounts.ts` accepts email/password login and phone/password login, but the registration schema still requires a phone number, password, and display name.
- `AccountsService.register` requires the OTP sender, creates a pending-verification account, and issues a phone-verification challenge.
- `AccountsService.login` already supports email/password and legacy phone/password login.
- `/api/v1/accounts/logout` already revokes the supplied refresh-token session.
- No password-recovery route or account-profile editing route is present in the inspected Accounts routes.
- `AccountRow.phone`, session responses, account views, login throttling, and owner-bootstrap logic currently assume a phone string. These call sites must be audited before making phone optional.

## Why email-only registration is not safe to implement as a small patch

The database currently requires a unique non-null phone on every user. Email-only registration therefore cannot create a valid account without changing the identity schema. A fabricated phone value or placeholder would corrupt the meaning of contact data and could leak into APIs, profile screens, rate limiting, or other modules.

Changing the parent `users` table is also not a routine column alteration: multiple tables reference `users(id)`, and a table-rebuild migration can affect foreign-key integrity and dependent data. No migration should be written or applied until its exact behavior is demonstrated against an isolated copy of the complete migration chain and representative legacy rows.

## Required implementation sequence

1. Inventory every schema and code dependency on `users.phone`, including all foreign keys, queries, API response types, rate-limit keys, owner bootstrap, and frontend assumptions.
2. Design a backward-compatible identity schema that supports accounts with email and password but no phone, while retaining legacy phone/OTP accounts and existing IDs, roles, credentials, sessions, and dependent records.
3. Prove the migration against a disposable D1/SQLite test database populated with representative legacy accounts and dependent rows. Verify row counts, foreign keys, unique email behavior, and rollback/failure behavior.
4. Add email/password registration with database-enforced unique email and no OTP/SMS dependency. Keep the legacy phone/OTP endpoints operational for existing accounts during transition.
5. Add single-use, expiring, hashed password-recovery tokens with rate limiting and tests. Do not claim delivery works until an email provider is explicitly approved and configured; keep provider integration separate from token lifecycle.
6. Add authenticated account-data editing with ownership checks and uniqueness handling. Preserve stable user IDs and artisan-profile ownership.
7. Clarify logout semantics: current logout revokes one refresh-token session; do not introduce a new device/session-management product feature. Add tests proving the submitted refresh token cannot be reused.
8. Add regression coverage for legacy phone login/OTP, email login, email registration, duplicate email races, recovery-token expiry/reuse, profile edits, and logout.
9. Update this module contract and the requirement matrix with exact test evidence and commit references.

## Explicit boundaries

- No SMS or phone verification is required for the Mona email/password path.
- Do not remove legacy phone/OTP compatibility as part of the additive change.
- Do not fabricate phone numbers or store synthetic contact values.
- Do not provision a paid email provider or other paid service without approval.
- Do not run migrations against staging or production D1 without explicit approval.
- Until the isolated migration proof exists, keep this implementation marked BLOCKED rather than claiming registration is complete.

## Verification status

This is a source-based assessment only. No code, migration, D1 database, deployment, or automated test was changed or run as part of this assessment.
