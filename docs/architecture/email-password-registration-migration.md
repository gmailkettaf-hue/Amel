# Email/Password Registration — Implemented Contract

**Status:** IMPLEMENTED — live-user acceptance pending.
**Authoritative decision:** [ADR-013: Firebase Email/Password Public Registration](../decisions/ADR-013-firebase-email-password-auth.md).



**Status:** SUPERSEDED — DO NOT IMPLEMENT.
**Superseding decision:** [ADR-010: Google and Facebook Authentication](../decisions/ADR-010-google-facebook-auth.md), accepted 2026-12-25.

## Resolution

The earlier imported Mona requirement proposed email/password registration and password recovery without SMS. The product owner subsequently selected a different, explicit public authentication contract:

- Google and Facebook are the only public registration and sign-in methods.
- Phone is optional.
- No password, email/password registration, phone OTP, SMS, or password-recovery flow is required.
- Provider identities are keyed by immutable provider subject; email alone is not sufficient to link accounts.
- Admin privileges remain server-side and cannot be selected by the client.

This decision is implemented in the current source through the social-auth routes, provider identity model, nullable phone support, and shared Google/Facebook controls. The actual provider journeys remain subject to provider configuration and user-facing verification.

## Required handling

1. Do not implement the email/password schema migration described in the historical assessment.
2. Do not reintroduce public password, phone/OTP or SMS registration/login routes.
3. Keep phone optional; never generate synthetic phone values.
4. Continue validating Google and Facebook provider configuration separately.
5. Keep production migrations, secret changes and deployments behind explicit approval.

## Historical note

The prior assessment's discussion of `users.phone NOT NULL`, password registration, password recovery, and a backward-compatible email-only identity migration is retained only as historical context. It is not an active implementation plan and must not be used to define current acceptance criteria.

## Implemented behavior

- Public signup uses Firebase Authentication Email/Password.
- A new account receives only the server-assigned customer role; no client-supplied role is accepted.
- The UI sends a Firebase email-verification message after registration and blocks sign-in until the Firebase account reports `emailVerified: true`.
- Password recovery sends Firebase's `PASSWORD_RESET` email action.
- The backend verifies Firebase token signature and claims, rechecks account status and revocation state, applies rate limits, and only then issues an Amal session.
- Google sign-in remains available; Facebook is incomplete. Phone OTP/SMS remains out of scope.

Do not treat mocked E2E tests or provider preflight as live acceptance. A dedicated staging test account must complete the real verification and reset-email journey before the authentication gate can be marked verified.
