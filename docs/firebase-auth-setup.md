# Amal Authentication and Core Gateway

Firebase Authentication is the identity provider for email/password registration, email verification, password reset, and Firebase-backed social identity. Amal remains authoritative for application accounts, roles, permissions, and sessions in Cloudflare D1.

## Firebase project

Project ID: `amal-production-518812`.

Enable Email/Password in Firebase Authentication. Add `amal-core.pages.dev` to Firebase Authentication → Settings → Authorized domains. The sign-in and registration UI is built into Amal Core only. Its Pages build needs:

- `VITE_FIREBASE_API_KEY`
- `VITE_CORE_APP_URL=https://amal-core.pages.dev/`

For GitHub Actions builds, create the repository Actions variable `FIREBASE_WEB_API_KEY` with the same public Web API key. Both the manual Staging Pages preview and Core/Unified production build workflows pass this value to the Core build and fail early if it is missing. The staging preview uses the same Firebase project and API key; its Worker still uses the separate staging Worker configuration.

The Web API key is a public Firebase client configuration value. Do not place a service-account private key in a Vite variable.

## Cloudflare Worker variables

Configure these Worker variables in staging and production:

- `FIREBASE_PROJECT_ID=amal-production-518812` (configured as a Worker variable in `apps/backend/wrangler.toml` for staging and production)
- `FIREBASE_WEB_API_KEY`: the same Firebase Web API key used by the frontend. This key is used server-side only to call Firebase `accounts:lookup` and check account state, disabled status, email verification, and token revocation boundary.

Do not configure or upload a Firebase service-account private key. The backend verifies Firebase ID-token signatures using Google's Secure Token JWK set and uses the public Web API key for account-status verification.

## Authentication flow

1. Users create an account or sign in at Amal Core.
2. Email/password registration sends a Firebase email-verification message. The backend refuses to issue an Amal session until Firebase reports a verified email.
3. The Worker verifies the ID-token signature, issuer, audience, subject, issue/expiry times, and verified email claim.
4. The Worker calls Firebase `accounts:lookup` to reject deleted, disabled, unverified, or revoked Firebase identities.
5. The Worker links the Firebase UID to the existing active Amal account by normalized email, or creates a new active account with the `customer` role only. It never accepts a role from the client.
6. Amal issues its own access and refresh tokens. D1 remains the source of truth for account status, roles, and application permissions.
7. When Core opens another Amal application, it issues a short-lived, one-time handoff code. The destination exchanges that code for a separate Amal session. The code is stored only as a hash, expires after 60 seconds, is bound to the destination origin, and can be consumed once.
8. Authentication controls shown outside Core redirect users to Core. The child app restores its session through the one-time handoff.

## Database migrations

The feature adds:

- `0037_firebase_auth.sql`: Firebase UID mapping.
- `0038_firebase_auth_rate_limits.sql`: per-UID and per-IP Firebase sign-in rate limits.
- `0039_auth_handoff.sql`: short-lived one-time Core-to-app handoff codes.

Apply these migrations to staging first. Run the complete CI and staging end-to-end tests before considering production. Do not run production migrations or deploy the Worker until the pull request is approved.

## Security behavior

- New public accounts receive only `customer`.
- Existing Amal roles and account states are preserved; pending or suspended accounts cannot be activated by Firebase sign-in.
- A Firebase UID or email collision across different Amal accounts is rejected.
- Handoff codes are origin-bound, one-time, hashed at rest, and short-lived.
- Amal access tokens are short-lived; refresh sessions are stored and revocable in D1.
- Firebase account status and revocation are checked when establishing a new Amal session. Existing Amal sessions are independent of Firebase: Amal account status and roles are checked by the Worker, D1 refresh-token revocation applies immediately to refreshes, and already-issued access tokens expire within 15 minutes.
