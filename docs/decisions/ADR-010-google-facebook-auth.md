# ADR-010: Google and Facebook Authentication

**Supersession notice (2026-12-26):** ADR-013 now authorizes Firebase Email/Password public registration, email verification and email password reset. Google sign-in remains available; Facebook remains incomplete. ADR-013 supersedes only the conflicting public-registration/password restrictions below; the server-side identity and role-security requirements in this ADR remain active.


- **Status:** Historical decision amended by ADR-013; Google identity-security requirements remain active
- **Date:** 2026-12-25
- **Scope:** Public account registration and sign-in for Amal

## Decision
1. Google and Facebook remain the public registration providers.
2. Email/password sign-in is supported for active accounts that already have a password credential provisioned by an authorized workflow.
3. Public signup does not create password credentials; phone remains optional and no SMS or OTP is required for social signup.
4. Public signup can assign only `customer` and `artisan`.
4. Provider identities are keyed by immutable provider subject, never email alone.
5. Google ID tokens are verified cryptographically against JWKS and claims, including nonce.
6. Facebook access tokens are validated server-side with Meta's debug-token endpoint and matching `/me` identity. A server-issued one-time request challenge is consumed, but Facebook's bearer token does not carry Google's ID-token nonce claim.
7. Admin privileges are server-side only. Owner bootstrap must use a protected email allowlist and a verified Google identity.
8. Production migrations, secrets and deployments require separate explicit approval.

## Consequences
- The product owner has confirmed there are no existing customer/artisan accounts to preserve. No synthetic phone values are allowed.
- Phone is nullable in the social-account schema; session types allow a null phone.
- At the time of ADR-010, public registration used Google/Facebook only. ADR-013 supersedes that restriction by approving Firebase Email/Password public registration, verified email and email password reset. Session refresh/logout and server-side role controls remain.
- The selected Google Identity Services flow uses popup credentials and authorized JavaScript origins.
- A successful source edit or mocked E2E test is not proof of live provider operation.

## Current implementation
See [the authentication roadmap](../architecture/google-facebook-auth-production-roadmap.md).

- Backend Google JWKS verification and Facebook server-side token verification are implemented in source.
- Server-issued five-minute, provider-scoped, single-use nonce challenges are implemented.
- Customer, Artisan, Admin, Advertising and Reels social sign-in controls are implemented.
- Firebase Email/Password public signup and password recovery are now governed by ADR-013; the legacy Accounts password route is not the Firebase public signup flow. Phone OTP/SMS remain out of scope.
- Legacy hardcoded phone-based owner promotion is removed; verified Google email allowlisting is the owner bootstrap path.
- Migrations `0025_social_auth.sql`, `0026_social_auth_nonces.sql`, and `0027_nullable_user_phone.sql` are recorded as applied to production D1.
- Migration `0028_social_auth_rate_limits.sql` is merged to `main` but remains unapplied to production D1; it must be included in a separately approved, coordinated release.
- Google Client ID configuration is present in the five login-enabled Pages apps and the Worker configuration. This does not prove a successful live Google login; the deployed Worker must also be brought to a compatible version through an approved release.
- Facebook remains incomplete: the Meta app is in Development mode and the Facebook Worker secrets/public Pages IDs were absent at the last configuration review. Do not present Facebook sign-in as operational.
- GitHub Actions run `51837029625` passed typecheck, lint, validation scripts, architecture validation, unit/integration tests, Playwright E2E, all workspace builds and six-app PWA checks. Its provider journeys are mocked and do not validate live Google/Facebook OAuth.
- Staging/production deployment, secret changes and additional production migrations remain unauthorized without separate explicit approval.

## Remaining release gates
1. Complete a real Google sign-in journey against a compatible deployed Worker, including cancellation, expired/replayed challenge, role selection, refresh and logout.
2. Configure the Meta App ID/App Secret and corresponding public Pages IDs; move the Meta app to Live only through the owner's authorized Meta workflow.
3. Apply migration `0028` only in an explicitly approved release with the required schema/deployment coordination.
4. Verify staging/production runtime and schema parity from the same approved commit.
5. Obtain separate explicit approval before any staging/production migration, secret mutation or deployment.

**Do not describe authentication as fully connected until real provider sign-in tests succeed.**
