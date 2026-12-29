# Firebase Email/Password Registration — Implemented Contract

**Status:** IMPLEMENTED — live-user acceptance pending.  
**Authoritative decision:** [ADR-013: Firebase Email/Password Public Registration](../decisions/ADR-013-firebase-email-password-auth.md).

## Current behavior

- Public registration and sign-in use Firebase Authentication Email/Password.
- Registration sends a Firebase verification email. An unverified Firebase identity cannot receive an Amal application session.
- Password recovery sends Firebase's email `PASSWORD_RESET` action.
- Google sign-in remains available as an alternative public sign-in method.
- Facebook remains incomplete and is not advertised as operational.
- Phone OTP and SMS are out of scope; phone remains optional.
- A newly created Amal account receives only the server-assigned `customer` role.
- Existing active Amal accounts may be linked to a verified Firebase identity without changing their existing server-assigned roles. Suspended or pending accounts cannot be activated by Firebase sign-in.
- The backend validates Firebase RS256 signature, issuer, audience, expiry, issue time, authentication time, verified email, account status, revocation boundary and rate limits before issuing an Amal session.

## Security constraints

1. Never accept roles from the browser during Firebase registration.
2. Never grant artisan, admin or super-admin privileges from Firebase claims or client input.
3. Do not create synthetic phone numbers.
4. Do not store passwords, Firebase ID tokens or refresh tokens in logs.
5. Keep the Firebase Web API key in the Core browser build only; JWT signing keys and server secrets remain in Worker secrets.
6. Do not add SMS/OTP or paid providers without a new ADR and explicit cost approval.

## Acceptance required before the authentication gate can be marked verified

1. Register a dedicated staging test account.
2. Follow the email verification link and confirm the verified state.
3. Sign in and verify a customer-only Amal session.
4. Request password reset, receive the email, set a new password and sign in again.
5. Revoke the Firebase account/session and confirm an old ID token cannot create an Amal session.
6. Verify role preservation and that a customer cannot self-upgrade to artisan/admin.

Mocked E2E tests and Firebase provider preflight checks are not substitutes for this real-user acceptance.
