# ADR-013: Firebase Email/Password Public Registration

- **Status:** Accepted product decision; implementation merged; live-user acceptance pending
- **Decision date:** 2026-12-26
- **Scope:** Public registration, email verification, password recovery and sign-in for Amal Core

## Decision

1. Firebase Authentication Email/Password is an approved public registration and sign-in method.
2. New accounts must verify their email address before Amal issues an application session.
3. Password recovery is performed through Firebase's email reset flow. Amal does not implement SMS, phone OTP or password reset by SMS.
4. Google sign-in remains available as a public sign-in method.
5. Facebook remains incomplete and must not be presented as operational until Meta credentials and a real sign-in journey are validated.
6. A new Firebase identity receives only the server-assigned `customer` role. A user cannot request `artisan`, `admin` or `super_admin` through the browser.
7. When an email matches an existing active Amal account, the Firebase identity may be linked without changing the existing server-assigned roles. Suspended or pending accounts cannot be activated by Firebase login.
8. Firebase ID tokens must be verified server-side for RS256 signature, issuer, audience, expiry, issued-at, authentication time, verified email, Firebase account status and revocation boundary.
9. Phone remains optional. No SMS or phone OTP is introduced.
10. Firebase public Web API key is a browser configuration value, not an application secret. JWT signing keys and other server secrets remain in Cloudflare Worker secrets.
11. Google/Firebase identity does not grant organization ownership or administrator privileges; organization roles remain server-controlled.

## Relationship to ADR-010

This ADR supersedes ADR-010 only where ADR-010 limited public registration to Google/Facebook and prohibited public email/password registration or reset. Google sign-in remains. Facebook remains disabled/incomplete pending Meta configuration and live validation. All other ADR-010 security rules—immutable provider identity, server-side role assignment, verified owner bootstrap and explicit production approval—remain in force unless this ADR explicitly changes them.

## Implementation status

- Core contains Firebase Email/Password registration, email verification, login and password-reset UI.
- Backend verifies Firebase ID tokens and Firebase account status before issuing Amal sessions.
- New Firebase identities receive only the `customer` role; existing active Amal roles are preserved during identity linking.
- Rate limiting, account revocation checks and suspended/pending account rejection are implemented.
- The staging Core preview host configuration was corrected so the auth component recognizes the staging Core origin rather than redirecting to production.
- Mocked Playwright E2E tests cover sign-in, network error recovery, public registration, verification-email dispatch, unverified-account rejection and password-reset email dispatch.
- Live sign-in with a dedicated staging test account remains a release gate. A mocked test or Firebase provider preflight is not proof of a real user journey.

## Acceptance evidence required

1. Register a dedicated test account from the staging Core domain.
2. Receive and follow the Firebase verification email; confirm unverified identities cannot obtain an Amal session.
3. Sign in after verification and confirm the backend issues a customer-only session.
4. Request password reset and verify the email is delivered and the new password works.
5. Revoke the Firebase session and confirm an old ID token cannot create a new Amal session.
6. Confirm existing Artisan/Admin roles cannot be self-assigned or escalated through Firebase registration.
7. Record redacted request IDs, timestamps and test results without storing passwords or ID tokens.

No production authentication secrets, production database schema or production deployment is changed by this ADR.
