# Accounts Module

## 1. Purpose and ownership
Root identity module. Owns social account registration, provider identities, sessions, roles, social-auth challenge/rate limiting, and global user blocks.

## 2. Owned database tables
- users
- user_credentials (legacy schema retained where required by migration history; not a public password-login contract)
- sessions
- user_roles
- verification_tokens (legacy schema retained where required by migration history)
- login_attempts (legacy schema retained where required by migration history)
- user_blocks
- owner_bootstrap_lock
- owner_bootstrap_audit
- social_auth_identities
- social_auth_nonces
- social_auth_rate_limits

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

Commands:
- issue a provider-scoped social-auth challenge
- register/sign in with a verified Firebase Email/Password or Google identity; Facebook remains disabled until provider acceptance
- add an allowed public role to an already-linked provider identity
- rotate refresh token
- logout/revoke the supplied refresh-token session
- block and unblock a user

Current public authentication contract:
- Firebase Email/Password public registration requires email verification; password reset is sent by Firebase email. Google sign-in remains available; Facebook is incomplete.
- Phone is optional and may be null. No phone OTP or SMS is part of the public auth flow.
- Firebase identities are verified server-side for signature, issuer, audience, time claims, verified email, account status and revocation before an Amal session is issued.
- New Firebase identities receive only the server-assigned customer role. Existing active account roles are preserved when linking; suspended/pending accounts cannot be activated by Firebase.
- Google identities are keyed by immutable provider subject and verified server-side against JWKS and required claims, including the server-issued nonce. Email alone must not auto-link Google identities.
- Admin/super-admin roles are never accepted from client-supplied roles.
- Facebook access tokens are validated server-side with Meta's debug-token endpoint and matching app/user identity. The one-time server challenge is consumed, but Facebook's access token does not carry Google's ID-token nonce claim.
- Refresh and logout remain server-side session operations.

The owner bootstrap path is separate from public signup. It requires the configured, verified Google email allowlist and matching bootstrap lock/audit/super-admin state. No client-selected role can grant owner privileges.

Queries: current account, account by ID, role set, block relationship, account metrics, and admin account listing.

## 5. Domain events
- Accounts.UserRegistered
- Accounts.UserBlocked
- Accounts.UserUnblocked
- Accounts.UserRolesChanged
- Accounts.UserStatusChanged

Events are appended through shared/events and committed in the same D1 batch as the state change.

## 6. Dependencies and allowed cross-module calls
- Depends on shared/auth, shared/errors, shared/events, shared/logging and shared/schemas.
- Does not depend on any other business module.
- Provider verification is server-side. Provider secrets must never be exposed to frontend build variables.
- No dynamic permissions tables in MVP. Roles are the fixed shared enum.

## 7. Authentication configuration and release gates

Public Pages build variables (Core only):
- `VITE_FIREBASE_API_KEY`
- `VITE_GOOGLE_CLIENT_ID`
- `VITE_FACEBOOK_APP_ID` (only after Meta is configured)

Worker-side configuration:
- `FIREBASE_PROJECT_ID`
- `FIREBASE_WEB_API_KEY`
- `GOOGLE_CLIENT_ID`
- `FACEBOOK_APP_ID`
- `FACEBOOK_APP_SECRET`
- protected `OWNER_BOOTSTRAP_EMAIL` allowlist

Configuration presence alone does not prove successful authentication. Real Google and Facebook sign-in, cancellation, expired/replayed challenges, provider outage, role selection, refresh and logout must be verified. Facebook must not be presented as working until its Meta app and Worker configuration are complete.

Production migration, secret mutation, and deployment require separate explicit approval.

## 8. Test plan and Definition of Done
- Firebase ID-token verification: signature, issuer, audience, expiry, issued-at, verified email, authentication time, Firebase account status, revocation boundary and rate limit.
- Firebase registration sends verification email; password reset uses Firebase email; unverified accounts cannot obtain an Amal session.
- Google ID-token verification: issuer, audience, expiry, issued-at, verified email and nonce.
- Facebook token validation: app ID, token validity and matching /me user ID; challenge replay rejection.
- Provider mismatch, malformed/expired credentials, expired/replayed challenge, and provider outage.
- Challenge rate limit: 10 attempts per provider/action/IP per 15-minute window; hashed keys only.
- New social account with null phone; no synthetic phone values.
- Existing provider identity adds only allowed public roles; no privilege escalation.
- Owner bootstrap requires verified allowlisted Google identity and matching bootstrap audit/lock.
- Session refresh rotation, logout revocation, stale-token rejection and account status/role freshness.
- D1 tests use isolated Workers test storage and apply all migrations before each test file.
- DoD: all owned tables are migrated; public endpoints validate with Zod; auth guards are ordered correctly; outbox events are batched with writes; no cross-module SQL; tests, typecheck, lint, architecture validation and build pass.

## Security review notes
- The auth guard revalidates active account status and current role assignments from D1 on each authenticated request rather than trusting stale JWT role claims.
- Session rotation is a conditional D1 batch that consumes the old refresh session before inserting the replacement; logout revokes by refresh-token hash.
- The legacy Accounts `/login` password-credential route and phone/OTP/SMS routes are not the public signup flow. Public email/password registration, email verification and password reset run through Firebase Identity Toolkit from Core; `/firebase/session` accepts only a verified Firebase ID token.
- D1-backed social-auth throttles exist. Cloudflare edge rate-limit rules are not verified by this source document.

## Admin command guarantees
- Admin role changes are prepared by Accounts and can only replace roles for an active, eligible, non-super-admin account. The prepared statements remain composable with Admin-owned audit statements in one D1 batch.
- Role replacement handles accounts that currently have no role rows without relying on the previous DELETE row count; all role inserts independently recheck the account invariant and super-admin exclusion.
- Account status changes are conditional on the previously read status and exclude super-admin accounts. Both commands append their Accounts-owned Outbox event in the same batch.
