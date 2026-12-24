# Accounts Module

## 1. Purpose and ownership
Root identity module. Owns account registration, phone verification, credentials, sessions, roles, atomic IP/account login throttling and global user blocks.

## 2. Owned database tables
- users
- user_credentials
- sessions
- user_roles
- verification_tokens
- login_attempts
- user_blocks
- owner_bootstrap_lock
- owner_bootstrap_audit

## 3. Public API exports
- registerAccountsRoutes(app)
- accountsAuth (DI implementation registered by backend bootstrap)
- getAccountById(userId)
- getAccountMetrics(db), listAccountsForAdmin(db)
- prepareAdminRoleChange(db, input), prepareAdminStatusChange(db, input) — prepared account-owned statements for atomic Admin orchestration
- hasUserBlock(blockerUserId, blockedUserId)
- blockUser(blockerUserId, blockedUserId, reason?)
- unblockUser(blockerUserId, blockedUserId)
- runAccountsMaintenance(db)

No other module may import this module's repositories or services.

## 4. Commands and queries
Commands: register, request OTP, verify OTP, login, rotate refresh token, logout, block, unblock.

Current verified authentication behavior:
- Login accepts email/password and legacy phone/password.
- Email is nullable on `users` and protected by a unique partial index.
- Registration still requires phone/password and phone OTP verification.
- Logout revokes the refresh-token session supplied by the caller.
- Login attempts are reserved atomically against the per-IP and per-account ceilings in one D1 statement; successful attempts are marked after credential verification.
- Password recovery and account-profile editing routes are not yet implemented.

The preconfigured owner identity is promoted to `super_admin` only after a successful password login. Promotion is restricted by the repository to the configured owner phone, an active account, a verified phone, and the singleton bootstrap lock; ordinary accounts cannot receive this role through login. Owner promotion is audited.

Queries: current account, account by ID, role set, block relationship.

## 5. Domain events
- Accounts.UserRegistered
- Accounts.UserVerified
- Accounts.UserBlocked
- Accounts.UserUnblocked
- Accounts.UserRolesChanged
- Accounts.UserStatusChanged

Events are appended through shared/events and committed in the same D1 batch as the state change.

## 6. Dependencies and allowed cross-module calls
- Depends on shared/auth, shared/errors, shared/events, shared/logging and shared/schemas.
- Does not depend on any other business module.
- Password hashing follows ADR-001. OTP delivery is abstracted by OtpSender; deterministic OTP is dev/test only under ADR-002.
- No dynamic permissions tables in MVP. Roles are the fixed shared enum.

## 7. Email/password integration — implementation status
The approved additive target is email/password registration and login without SMS, while preserving existing phone/OTP accounts.

Current blocker: migration `0003_accounts.sql` defines `users.phone` as `NOT NULL UNIQUE`; `0019_user_email.sql` only adds nullable email and its unique index. The user row, repository types, account response, login throttling, and owner-bootstrap logic still assume a phone value. Do not use synthetic phone values or remove legacy phone/OTP behavior.

The migration and implementation prerequisites are documented in [Email/Password Registration — Safe Migration Assessment](../../../../../docs/architecture/email-password-registration-migration.md). Email-only registration remains BLOCKED until the schema strategy is proven against an isolated database containing the complete migration chain and representative dependent rows.

## 8. Test plan and Definition of Done
- Existing tests: password hash/verify, JWT sign/verify, phone normalization, rate limits, concurrent cross-IP account throttling and role guards.
- Existing D1 integration: registration atomicity, duplicate phone conflict, OTP expiry/attempt lock, session rotation/revocation, block uniqueness.
- Existing endpoint tests: success and 400/401/403/404/409/422/429 paths where applicable.
- D1 tests use isolated Workers test storage and apply all migrations before each test file.
- Additional required tests: email-only registration, unique-email race, legacy phone/OTP regression, email login, password-recovery token expiry/single-use, account-data editing, and logout token reuse rejection.
- DoD: all owned tables are migrated; all public endpoints validate with Zod; auth guards are ordered correctly; outbox events are batched with writes; no cross-module SQL; tests, typecheck, lint, architecture validation and build pass.


## Security review notes — 2026-12-24

- The auth guard revalidates active account status and current role assignments from D1 on each authenticated request rather than trusting stale JWT role claims.
- Session rotation is a conditional D1 batch that consumes the old refresh session before inserting the replacement; logout revokes by refresh-token hash.
- Production OTP delivery remains intentionally unavailable until a real provider is configured. The fixed development code is gated to dev/test or an explicit staging bypass.
- D1 login/OTP throttles exist. Cloudflare edge rate-limit rules are not verified by this source document.
- Automated tests remain paused; these are source observations, not runtime certification.


## Admin command guarantees — 2026-12-24

- Admin role changes are prepared by Accounts and can only replace roles for an active, phone-verified, non-super-admin account. The prepared statements remain composable with Admin-owned audit statements in one D1 batch.
- Role replacement handles accounts that currently have no role rows without relying on the previous DELETE row count; all role inserts independently recheck the account invariant and super-admin exclusion.
- Account status changes are conditional on the previously read status and exclude super-admin accounts. Both commands append their Accounts-owned Outbox event in the same batch.
