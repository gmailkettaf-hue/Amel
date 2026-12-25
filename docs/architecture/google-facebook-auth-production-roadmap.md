# Amal — Google and Facebook authentication

**Implementation status:** Authentication changes were merged into `main` in PR #40 after the full CI workflow passed. This is not production-ready until external provider configuration, migration validation, and real-account tests are completed.

## Product contract
- Google and Facebook are the only public sign-in and registration methods.
- Phone is optional; no phone OTP, SMS, or password is required.
- Public signup can request only `customer` and `artisan`.
- Admin/super-admin is never accepted from client-supplied roles. Owner bootstrap is server-side and requires the configured, verified Google email.
- No synthetic phone values are created.

## Implemented and merged in `main`
- Google ID tokens are verified server-side using Google's RS256 JWKS, issuer, audience, expiry, issued-at, verified-email and nonce claims.
- A server-issued, provider-scoped nonce challenge expires after five minutes and is consumed atomically once.
- Facebook access tokens are checked server-side with Meta's debug-token endpoint; app ID and /me user ID are matched. The JavaScript SDK uses Graph API `v27.0`.
- Google/Facebook identities are stored by stable provider subject. Email-only automatic account linking is rejected.
- Existing linked social identities can add the selected public role without receiving privileged roles.
- Customer, Artisan, Admin, Advertising and Reels sign-in screens use shared Google/Facebook controls.
- Public phone/password registration, phone OTP and password-login routes have been removed. Session refresh/logout remain.
- Legacy hardcoded phone-based owner promotion has been removed; owner bootstrap is available only through the configured verified Google email.

## Important security qualification
The server-issued nonce is cryptographically checked against Google's ID-token nonce claim. Facebook access tokens do not carry this Google-style nonce claim; the server consumes a fresh provider-scoped challenge for each Facebook sign-in request and independently validates the bearer token with Meta. Do not describe this as cryptographic nonce binding of the Facebook token itself. HTTPS, Meta SDK CSRF handling, token expiry and server-side app/user binding remain required.

## Configuration
Set these public build-time variables for each Pages app that offers social login. The production and staging Pages workflows now pass the GitHub Actions repository/environment variables `GOOGLE_CLIENT_ID` and `FACEBOOK_APP_ID` into the Vite build as `VITE_GOOGLE_CLIENT_ID` and `VITE_FACEBOOK_APP_ID`. These are public identifiers, not secrets. Add the correct values to the relevant GitHub Variables before any Pages deployment:
- `VITE_GOOGLE_CLIENT_ID`: exact Google OAuth Web Client ID.
- `VITE_FACEBOOK_APP_ID`: Meta App ID.

Set these server-side Worker values:
- `GOOGLE_CLIENT_ID`: same Web Client ID.
- `FACEBOOK_APP_ID`: same Meta App ID.
- `FACEBOOK_APP_SECRET`: Meta App Secret as a Cloudflare Worker secret; never expose it to Vite.
- `OWNER_BOOTSTRAP_EMAIL`: exact owner email allowlist as a protected Worker variable; never client-controlled.

The five sign-in apps now permit only the required Google Identity Services and Facebook SDK sources in their CSP, and use `Cross-Origin-Opener-Policy: same-origin-allow-popups` for popup compatibility. The current production Wrangler config contains the Google Client ID. Meta App ID/secret and owner email have not been confirmed here. The frontend workflow only injects public IDs; it does not configure the Worker secret. Google Authorized JavaScript origins must include `https://amal-customer.pages.dev`, `https://amal-artisan.pages.dev`, `https://amal-admin.pages.dev`, `https://amal-advertising.pages.dev`, and `https://amal-reels.pages.dev` (plus the staging app origins before staging tests). `https://amal-core.pages.dev` alone is not sufficient because the provider buttons run on the individual app origins. No values are invented or written into production configuration.

## Database and release status
- Migration `0025_social_auth.sql` makes phone nullable and creates provider identity storage.
- Migration `0026_social_auth_nonces.sql` creates the nonce challenge store.
- PR #40 was merged into `main` after CI run `51814537144` passed typecheck, lint, architecture validation, unit/integration tests, end-to-end browser tests, workspace builds, and PWA validation.
- No production secret was changed and no deployment was made.

## Required completion gates
1. Configure real Google and Meta app IDs in Pages build settings and Cloudflare Worker settings.
2. Validate the entire D1 migration chain and foreign keys in a disposable local database.
3. Run backend, shared UI, customer, artisan and admin typechecks/tests/builds; fix failures.
4. Test both providers with real test accounts, including cancellation, wrong role, expired/replayed nonce, provider outage and session refresh/logout.
5. Confirm owner bootstrap email is configured securely and can promote only the intended verified Google identity.
6. PR #40 is merged; retain the successful CI run as the code-validation evidence.
7. Obtain separate explicit approval before applying staging/production migrations or deploying.

**Do not mark authentication 100% complete until every gate above has evidence.**

## Read-only production audit (2026-12-25)
- The production Worker `amal-backend` has the Google Web Client ID configured. The Facebook App ID, Facebook App Secret, and `OWNER_BOOTSTRAP_EMAIL` are not present in its current bindings/secrets. An `OWNER_BOOTSTRAP_SECRET` exists, but the merged implementation reads `OWNER_BOOTSTRAP_EMAIL`; these are not interchangeable.
- Production D1 records migrations through `0024_paddle_subscriptions.sql`. Tables `user_identities` and `social_auth_nonces` are absent; migrations `0025_social_auth.sql` and `0026_social_auth_nonces.sql` are not applied.
- **Critical migration blocker:** a read-only count found one active production user, two role rows (`admin` and `super_admin`), one session, and one credential row. The account has both email and phone values. No social-identity table exists yet, so the existing account has no provider identity to authenticate through the new Google/Facebook-only flow.
- **Critical owner-bootstrap code conflict:** `social-auth.service.ts` checks for an existing account with the verified email and throws a conflict before reaching `ensureOwnerRoleByVerifiedEmail`. Therefore, even after `OWNER_BOOTSTRAP_EMAIL` is configured, the existing production account cannot be linked by the current code. Add a narrowly allowlisted, Google-verified owner-linking path that attaches the provider subject to this exact existing account without accepting client-supplied privileged roles. Preserve the current anti-takeover behavior for every other email collision.
- The migration `0025_social_auth.sql` currently rebuilds `users` by dropping the original table. Because several child tables reference `users(id)` with `ON DELETE CASCADE`, this can delete the existing account's roles, session, credentials, and other dependent records. D1 documentation explicitly confirms that `PRAGMA defer_foreign_keys = ON` does not disable `ON DELETE CASCADE`. The migration must not be applied as written. Redesign it to preserve all existing dependent rows and prove it against an isolated copy before any environment is migrated.
- Production `PRAGMA foreign_key_check` returned no violations. All audit queries were read-only; no production data or Worker configuration was changed.

## Read-only staging audit (2026-12-25)
- The configured staging D1 database is `amal-staging`. Its migration history currently ends at `0023`; `0024_paddle_subscriptions.sql`, `0025_social_auth.sql`, and `0026_social_auth_nonces.sql` are not recorded there.
- Staging has zero rows in `users`, `user_roles`, and `artisan_profiles`; `PRAGMA foreign_key_check` returned no violations.
- Staging is therefore not yet a valid migration rehearsal for the current production state: it is behind the production migration history and does not contain the existing production account/dependent-row shape. Bring its schema up to date only after reconciling the migration history, then test with synthetic representative legacy rows in an isolated database.
- The staging audit was read-only. No staging or production migration was applied, and no Worker configuration or deployment was changed.

## Remediation in progress — safe migration and legacy owner link
- Working branch: `fix/social-auth-safe-migration-owner-link`.
- CI rejected both in-place `ALTER COLUMN` and D1 does not support `PRAGMA writable_schema` (Cloudflare explicitly disallows it). The safe canonical schema is now corrected at its source: migration `0003_accounts.sql` defines `phone TEXT UNIQUE` (nullable), while migration `0025_social_auth.sql` only adds social identity storage and never rebuilds `users`. This is correct for fresh D1 provisioning. **It does not retrofit databases where 0003 has already been applied**; the current production and staging databases therefore require a separately planned, verified export/import into newly provisioned D1 databases before social signup can be enabled. Do not deploy this code to the existing databases as-is.
- Added a narrow legacy-owner linking path: it only attaches a Google identity after a verified Google email matches the protected `OWNER_BOOTSTRAP_EMAIL` and the same active user is already named by the singleton owner bootstrap lock, the owner bootstrap audit record, and the `super_admin` role. Email collision alone still does not link accounts.
- Added an integration test covering a pre-existing owner with phone, admin/super-admin roles, credentials and a pre-existing session; it checks that Google linking preserves these records and creates a session.
- The first CI run rejected `ALTER COLUMN`; the `writable_schema` fallback was discarded because Cloudflare D1 does not permit it. The current branch uses the corrected nullable-phone schema for fresh databases and a non-destructive social identity migration. A new CI run is pending. The existing production/staging D1 databases remain unchanged and require a separate database replacement/import plan before deployment.


## Existing D1 compatibility plan
- The production and staging databases already recorded migration `0003_accounts.sql` with `phone TEXT NOT NULL UNIQUE`. Editing that historical migration only changes fresh installations; it does not change either existing database.
- D1 cannot safely alter this constraint in-place using the supported runtime, and dropping/rebuilding `users` cascades into dependent records. Do not attempt either operation on the current databases.
- The safe migration path is a separately provisioned replacement D1 database built from the corrected canonical schema, followed by a verified export/import of the complete existing database contents and schema, integrity checks, and a controlled Worker binding cutover. This requires its own backup/restore rehearsal and explicit approval before creating replacement resources or switching bindings.
