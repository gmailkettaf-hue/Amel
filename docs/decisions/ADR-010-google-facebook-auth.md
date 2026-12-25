# ADR-010: Google and Facebook Authentication

- **Status:** Accepted product decision; implementation pending validation
- **Date:** 2026-12-25
- **Scope:** Public account registration and sign-in for Amal

## Decision
1. Google and Facebook are the only public registration/sign-in providers.
2. Phone is optional. New accounts do not require a password, SMS or OTP.
3. Public signup can assign only `customer` and `artisan`.
4. Provider identities are keyed by immutable provider subject, never email alone.
5. Google ID tokens are verified cryptographically against JWKS and claims, including nonce.
6. Facebook access tokens are validated server-side with Meta's debug-token endpoint and matching `/me` identity. A server-issued one-time request challenge is consumed, but Facebook's bearer token does not carry Google's ID-token nonce claim.
7. Admin privileges are server-side only. Owner bootstrap must use a protected email allowlist and a verified Google identity.
8. Production migrations, secrets and deployments require separate explicit approval.

## Consequences
- The user has confirmed there are no existing accounts to preserve. No synthetic phone values are allowed.
- Phone is nullable in the social-account schema; session types allow a null phone.
- Public legacy registration/login/OTP routes are retired. Session refresh and logout remain.
- The selected Google Identity Services flow uses popup credentials and authorized JavaScript origins.
- A successful source edit is not proof of production readiness. The complete migration chain and real provider journeys must be validated.

## Current implementation
See [the authentication roadmap](../architecture/google-facebook-auth-production-roadmap.md).

- Backend Google JWKS verification: implemented in source, untested.
- Facebook server-side token verification: implemented in source, untested.
- Server-issued five-minute, provider-scoped, single-use nonce challenges: implemented in source, migration not applied.
- Customer, Artisan, Admin, Advertising and Reels social sign-in controls: implemented in source, real provider configuration/testing pending.
- Public phone/password/OTP routes: removed from the accounts router.
- Legacy hardcoded phone-based owner promotion: removed; verified Google email allowlist is the only bootstrap path.
- Migrations 0025 and 0026: committed, not applied.
- Automated tests/build/CI: typecheck and lint fixes are committed; latest full CI run remains pending.
- Staging/production deployment: not authorized.
