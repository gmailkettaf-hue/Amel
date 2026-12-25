# Amal — Google & Facebook Authentication Production Roadmap

**Status:** BACKEND FOUNDATION IN PROGRESS — NOT PRODUCTION READY  
**Repository:** `gmailkettaf-hue/Amel`  
**Working branch:** `fix/social-auth-consistency` (PR review pending)  
**Product decision:** Google and Facebook are the approved registration/sign-in providers. Phone number and SMS/OTP are not required for creating or accessing a social account. Owner confirmed the product is still in development and has no existing user accounts to preserve. No synthetic phone values are permitted.

## 1. Why this work exists

The backend now has `POST /api/v1/accounts/social`, provider identity persistence, Google ID-token signature verification using Google's JWKS, and Facebook server-side token validation. Customer and Artisan frontends still use phone/password and OTP, so the product decision is not yet consistently implemented end-to-end.

The current identity schema is a hard blocker for social registration:

- `apps/backend/migrations/0003_accounts.sql` defines `users.phone TEXT NOT NULL UNIQUE`.
- `0019_user_email.sql` adds nullable email only.
- `AccountRow.phone`, session responses, account views, login throttling, owner bootstrap, and some UI code assume a phone string.
- `user_credentials`, `sessions`, `user_roles`, `verification_tokens`, `login_attempts`, `user_blocks`, and other domain tables reference `users(id)`.

A social account cannot be safely created without first solving the non-null phone constraint. Synthetic phone numbers are prohibited.

## 2. Confirmed source findings

| Finding | Evidence | Status |
|---|---|---|
| Google Client ID exists in Production Wrangler vars | `apps/backend/wrangler.toml` | VERIFIED IN SOURCE |
| Google Client Secret is not declared in Worker Env types | `apps/backend/src/types.ts` | VERIFIED IN SOURCE |
| Google/Facebook social route is registered | `apps/backend/src/modules/accounts/accounts.routes.ts` | VERIFIED IN SOURCE |
| Google JWKS signature and claims verifier; Facebook debug-token and profile verifier exist | `social-auth.service.ts` | VERIFIED IN SOURCE — nonce must be supplied by client; server-issued single-use nonce is not implemented |
| New account registration still requires phone + OTP | shared Accounts schema/service | VERIFIED IN SOURCE |
| Phone is non-null in base identity schema | migration `0003_accounts.sql` | VERIFIED IN SOURCE |
| Existing session/JWT issuance can be reused | AccountsService and crypto service | VERIFIED IN SOURCE |
| JavaScript Origin already entered in Google Console | user-confirmed in conversation | USER-CONFIRMED |
| OAuth login has been tested end-to-end | no evidence | NOT VERIFIED |

## 3. Implementation sequence

### Phase A — Lock the provider contract

- [ ] Google and Facebook are the only public registration/sign-in choices.
- [ ] No phone number, password, or SMS/OTP is required for a new social account.
- [x] Owner confirmed there are no existing accounts; the identity migration can use a clean pre-launch schema transition.
- [ ] Remove phone/password/OTP as public registration and login methods; phone remains optional profile data.
- [ ] Public signup may create only `customer` or `artisan`; never grant admin roles from provider claims.
- [ ] Admin access remains governed by the existing server-side role and owner-bootstrap controls.

**Exit:** approved API and account-linking contract documented.

### Phase B — Resolve identity schema safely (blocking)

- [ ] Inventory every `users.phone` read/write, type, index, rate-limit key, response, UI assumption and foreign-key dependency.
- [ ] Design an additive provider identity table, uniquely keyed by `(provider, provider_subject)`, with a foreign key to `users(id)`.
- [x] Add migration `0025_social_auth.sql`: nullable unique phone, active social-account defaults, provider identity table, and email uniqueness.
- [ ] Remove OTP-specific tables and old password/phone assumptions after all callers and admin workflows are migrated.
- [ ] Define admin bootstrap for social identities; current owner bootstrap still depends on phone verification.
- [ ] Validate migration against the full migration chain in an isolated local D1 database. Owner has no existing accounts, so no legacy-user fixture is required; schema and foreign-key integrity still must be checked.

**Exit:** isolated migration proof and regression evidence. No staging or production migration is part of this phase.

### Phase C — Backend provider integration

- [ ] Add typed Worker bindings for public Google/Facebook App IDs and server-only provider secrets where required.
- [x] Verify Google ID-token RS256 signatures against Google's JWKS; validate issuer, audience/authorized party, expiry, issued-at, verified email and nonce claim.
- [ ] Add server-issued, expiring, single-use nonce challenges and replay storage; current verifier only matches the nonce claim supplied by the client.
- [ ] Do not invent a Google redirect URI for the popup flow. The configured JavaScript Origin is relevant; an OAuth redirect URI is not required for this selected GIS popup contract.
- [x] Add server-side Facebook access-token debugging and `/me` identity matching, validating app ID, user ID and expiry.
- [ ] Add state/nonce binding, granted-permission validation and rate limits before production. Never trust a client-supplied Facebook profile as proof of identity.
- [x] Resolve provider identities by stable provider subject, reject duplicate provider identities, and block automatic email-only linking.
- [ ] Create a new account only after verified provider identity and an explicit allowed public role; default to customer if no role was selected.
- [ ] Reuse existing JWT access-token and refresh-session creation/rotation/revocation.
- [ ] Apply per-IP/provider rate limits, safe error responses, nonce replay protection and redacted logs.
- [ ] Do not log raw provider tokens, secrets, email addresses or authorization headers.

**Exit:** backend tests prove provider verification, invalid/expired/replayed token rejection, duplicate handling, account linking, role restrictions and session lifecycle.

### Phase D — Frontend integration

- [ ] Add Google and Facebook sign-in controls to Customer and Artisan.
- [ ] Add the same shared provider behavior to other public sign-in surfaces after inventorying their current auth screens.
- [ ] Keep Admin sign-in protected; never expose public social signup as an admin path.
- [ ] Use the existing session storage/authentication contract and enforce the expected role after login.
- [ ] Remove phone/OTP as a required path for new social-account creation; preserve existing-account recovery/migration behavior until explicitly retired.
- [ ] Handle provider cancellation, blocked popup, missing SDK, network errors and account conflicts.

**Exit:** frontend tests and browser journeys cover customer and artisan signup/login, role mismatch, cancellation and sign-out.

### Phase E — Configuration and staging acceptance

- [ ] Confirm the exact Google OAuth Web Client ID used by the Worker and frontend.
- [ ] Confirm `https://amal-core.pages.dev` and every actual public sign-in origin that embeds Google Identity Services is allowlisted.
- [ ] Store server-only credentials as Cloudflare Worker secrets, never in Wrangler plaintext vars or frontend bundles.
- [ ] Configure the Meta app domains, allowed origins and server-side secret bindings.
- [ ] Deploy only to the explicitly authorized staging environment.
- [ ] Run end-to-end tests using real Google and Facebook test accounts and verify D1 account/identity/session records.
- [ ] Verify existing legacy account access and data ownership remain intact.

**Exit:** documented staging evidence for both providers and legacy-account regression.

### Phase F — Production release

- [ ] Confirm production D1 migration readiness and backup/restore evidence.
- [ ] Confirm provider settings and secrets in the production Worker.
- [ ] Review security findings, rate limits, logging redaction and privacy notices.
- [ ] Obtain explicit production migration and deployment approval.
- [ ] Deploy, then verify Google login, Facebook login, account creation, role enforcement, session refresh and logout using real accounts.

**Exit:** production user journeys pass and the release record contains exact commit, migration and deployment evidence.

## 4. Security invariants

1. Provider tokens are verified server-side; client claims are never trusted.
2. Google identity is keyed by stable `sub`, Facebook identity by stable Meta user ID.
3. Email is a contact/uniqueness attribute, not the provider identity key.
4. Never auto-link a provider identity to an existing account solely because an email string matches unless the existing account's email verification and linking policy are proven.
5. Provider callbacks/tokens must be bound to a fresh nonce and protected against replay.
6. Public provider sign-in can never create or grant `admin` or `super_admin`.
7. No synthetic phone numbers, fake OTP delivery, plaintext tokens, or secrets in source control.
8. Production D1 migrations, secret changes and deployments require separate explicit authorization.

## 5. Current blockers and execution controls

- **IN PROGRESS:** migration `0025_social_auth.sql` is committed but has not been applied or verified against D1.
- **IN PROGRESS:** backend social route and provider verifiers are committed; Customer/Artisan still use legacy phone/password/OTP screens, and no server-issued one-time nonce exists.
- **BLOCKED:** social owner bootstrap is gated by `OWNER_BOOTSTRAP_EMAIL`; the legacy phone/password owner-promotion path still exists and must be retired or isolated before social-only launch.
- **NOT STARTED:** frontend Google/Facebook SDK integration, automated tests, nonce/state protections, rate limits and real provider acceptance.
- **NOT AUTHORIZED:** production migration, production deployment, paid services or secret rotation.

Do not mark OAuth complete merely because Google Cloud accepts a JavaScript Origin or because a Client ID/Secret exists in Cloudflare.

## 6. Next single action

Finish the social account lifecycle: update admin bootstrap and role gates, integrate Google/Facebook buttons into Customer and Artisan, then validate the complete migration chain and provider journeys in an isolated environment. Do not deploy or apply migrations to staging/production without separate authorization.
