# Amal — Google and Facebook authentication

**Implementation status:** The Google/Facebook authentication implementation from PR #40 is merged into `main`. PR #41 was merged with the follow-up fixes for nullable phone, non-destructive social identity migration, and verified owner linking.

## Product contract
- Firebase Email/Password public registration requires verified email; password recovery uses Firebase email (ADR-013).
- Google sign-in remains available. Facebook remains incomplete and is not operational.
- Phone is optional; no phone OTP or SMS is used.
- New Firebase accounts receive only the server-assigned `customer` role; existing active roles are preserved during identity linking.
- Admin/super-admin is never accepted from client-supplied roles. Owner bootstrap is server-side and requires the configured, verified Google email.
- No synthetic phone values are created.

## Implemented
- Google ID tokens are verified server-side using Google's RS256 JWKS, issuer, audience, expiry, issued-at, verified-email and nonce claims.
- A server-issued, provider-scoped nonce challenge expires after five minutes and is consumed atomically once.
- Facebook access tokens are checked server-side with Meta's debug-token endpoint; app ID and /me user ID are matched. The JavaScript SDK uses Graph API `v27.0`.
- Google/Facebook identities are stored by stable provider subject. Email-only automatic account linking is rejected.
- Existing linked social identities can add the selected public role without receiving privileged roles.
- Amal Core provides the shared Firebase Email/Password form and Google sign-in controls. Customer, Artisan and other workspace navigation occurs after the Core session is established; role membership is checked server-side.
- Admin and Advertising continue using their existing access controls.
- Firebase Email/Password public signup, verification and email password reset are implemented in Amal Core. Backend Firebase token/account validation creates customer-only new accounts and preserves existing active server-assigned roles; session refresh/logout remain.
- Legacy hardcoded phone-based owner promotion has been removed; owner bootstrap is available only through the configured verified Google email.
- The follow-up adds a narrowly allowlisted Google owner-link path for an already bootstrapped super-admin account. It requires the verified allowlisted email plus matching bootstrap lock, audit row and super-admin role.

## Facebook nonce qualification
The server-issued nonce is cryptographically checked against Google's ID-token nonce claim. Facebook access tokens do not carry this Google-style nonce claim; the server consumes a fresh provider-scoped challenge for each Facebook sign-in request and independently validates the bearer token with Meta. Do not describe this as cryptographic nonce binding of the Facebook token itself. HTTPS, Meta SDK CSRF handling, token expiry and server-side app/user binding remain required.

## Configuration still required
Public Pages build variables:
- `VITE_FIREBASE_API_KEY`: Firebase Web API key for the Core browser build only.
- `VITE_GOOGLE_CLIENT_ID`: exact Google OAuth Web Client ID.
- `VITE_FACEBOOK_APP_ID`: Meta App ID (not operational until Meta is configured).

Server-side Worker variables/secrets:
- `FIREBASE_PROJECT_ID`: Firebase project ID.
- `FIREBASE_WEB_API_KEY`: Firebase Web API key used by the backend to re-check Firebase account status.
- `GOOGLE_CLIENT_ID`: same Web Client ID.
- `FACEBOOK_APP_ID`: same Meta App ID.
- `FACEBOOK_APP_SECRET`: Meta App Secret as a Cloudflare Worker secret; never expose it to Vite.
- `OWNER_BOOTSTRAP_EMAIL`: exact owner email allowlist as a protected Worker variable; never client-controlled.

The Pages workflows inject the public IDs from GitHub Actions variables; they do not configure Worker secrets. Google Authorized JavaScript origins must include `https://amal-core.pages.dev` and the staging Core origin used for live acceptance. Amal Core is the single public authentication gateway; legacy app origins redirect to Core.

## Database and development status
- Migration `0003_accounts.sql` defines `users.phone` as nullable for a clean database initialized from the current migration chain.
- Migration `0025_social_auth.sql` is additive: it creates the email index and provider identity table; it does not drop or rebuild `users`.
- Migration `0026_social_auth_nonces.sql` creates the nonce challenge store.
- The user confirms Amal is still in development and has no real customer/artisan accounts to preserve. Use a clean development D1 initialized from the current migration chain; do not spend time designing a production data export/import for this development task.
- A previous read-only audit found one bootstrap/admin record in the remote production D1. This is not a customer/artisan account. No remote database has been reset or migrated as part of this code change.
- CI run `51815907268` on PR #41 passed typecheck, lint, architecture validation, unit/integration tests with coverage, end-to-end tests, workspace builds, and PWA validation.
- No Worker deployment, remote D1 migration, or production secret change has been performed.

## Remaining release gates
1. Set the real Facebook App ID and App Secret, and confirm the owner bootstrap email.
2. Set the corresponding public GitHub Actions variables for each Pages app.
3. Initialize the development D1 from the current migration chain and verify the migrations and foreign keys.
4. Complete real Google and Facebook sign-in tests, including cancellation, expired/replayed challenge, provider outage, role selection, refresh and logout.
5. Obtain separate explicit approval before any staging/production migration or deployment.

**Do not describe authentication as fully connected until provider configuration and real sign-in tests succeed.**
