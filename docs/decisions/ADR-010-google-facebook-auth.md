# ADR-010: Google and Facebook Authentication

- **Status:** Accepted product decision; backend foundation implemented, frontend and validation pending
- **Date:** 2026-12-25
- **Scope:** Public account registration and sign-in for Amal

## Context

The current Accounts implementation is based on phone/password registration and OTP verification, with email/password login for accounts that already have an email. The product owner has since explicitly selected Google and Facebook as the public registration/sign-in methods and rejected mandatory phone collection and SMS/OTP for new accounts.

The existing schema is incompatible with that decision because `users.phone` is `NOT NULL UNIQUE`, and several account services and responses assume a phone string.

## Decision

1. Google and Facebook are the approved public registration/sign-in providers.
2. A new account must not require a phone number, password, SMS, or OTP.
3. Phone remains optional. The owner confirmed there are no existing user accounts to migrate; no synthetic phone values are permitted.
4. Provider identities are keyed by the provider's immutable subject identifier, not by email.
5. Provider identity verification occurs on the backend. Google tokens must be cryptographically verified and checked for issuer, audience, expiry, nonce and verified email. Facebook tokens must be validated server-side against Meta's provider contract.
6. Public provider signup may assign only approved public roles (customer/artisan). Provider claims must never grant admin or super-admin privileges.
7. Existing session, role and domain authorization contracts remain in use; social accounts receive stable internal user IDs.
8. Phone/password/OTP must be removed from public registration and login once the frontend is switched to social providers.
9. The selected Google integration uses Google Identity Services popup credentials posted to the backend. Under this flow, the Google Web Client's authorized JavaScript origins are required; a redirect URI is not required unless the implementation later changes to a redirect/code flow.
10. Production migrations, secret changes and deployments require separate explicit approval.

## Consequences

- The earlier Mona email/password target documented in `docs/product/MONA_SPEC_INTEGRATION.md` and `docs/product/MONA_AMEL_REQUIREMENTS_MATRIX.md` is superseded for public registration/sign-in by this later owner decision. The supporting product documents must be reconciled during implementation.
- The migration makes phone nullable and adds a separate provider-identity relation. It must still be validated against the complete migration chain and foreign-key graph.
- A safe migration cannot be assumed from source inspection alone. It must be proven against a disposable database created from the complete migration chain and representative dependent records.
- No provider integration is complete until real Google and Facebook test identities create or resolve the intended internal account and receive the existing Amal session contract.

## Implementation and verification

See [Google and Facebook Authentication Production Roadmap](../architecture/google-facebook-auth-production-roadmap.md).

Current status:
- Product decision: **ACCEPTED**
- Google Console JavaScript origin: **USER-CONFIRMED CONFIGURED**
- Backend provider routes/verifiers: **JWKS signature verification and nonce-claim matching implemented; server-issued one-time nonce and tests pending**
- Provider identity persistence: **IMPLEMENTED IN SOURCE — needs migration validation**
- Nullable-phone migration: **COMMITTED — not applied or verified**
- Frontend provider controls: **NOT IMPLEMENTED — Customer and Artisan still expose phone/password/OTP**
- Owner bootstrap: **social path requires `OWNER_BOOTSTRAP_EMAIL`; legacy phone/password promotion still exists and must be removed or isolated**
- Automated validation: **PAUSED BY USER INSTRUCTION**
- Staging/production deployment: **NOT AUTHORIZED**
