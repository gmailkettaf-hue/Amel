# Amal — Google & Facebook Authentication Production Roadmap

**Status:** PLANNED / IMPLEMENTATION BLOCKED AT IDENTITY-SCHEMA PROOF  
**Repository:** `gmailkettaf-hue/Amel`  
**Working branch:** `main` only  
**Product decision:** Google and Facebook are the approved registration/sign-in providers. Phone number and SMS/OTP are not required for creating or accessing a social account. Existing legacy accounts must not be orphaned or silently deleted.

## 1. Why this work exists

The current code has no Google or Facebook authentication route or provider integration. The Worker contains a Google Client ID, but the backend does not consume it. The frontend sign-in screens still use phone/password and OTP.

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
| No Google/Facebook OAuth route is registered | `apps/backend/src/index.ts`, Accounts routes | VERIFIED IN SOURCE |
| No Google/Facebook provider verifier exists | repository search | VERIFIED IN SOURCE |
| New account registration still requires phone + OTP | shared Accounts schema/service | VERIFIED IN SOURCE |
| Phone is non-null in base identity schema | migration `0003_accounts.sql` | VERIFIED IN SOURCE |
| Existing session/JWT issuance can be reused | AccountsService and crypto service | VERIFIED IN SOURCE |
| JavaScript Origin already entered in Google Console | user-confirmed in conversation | USER-CONFIRMED |
| OAuth login has been tested end-to-end | no evidence | NOT VERIFIED |

## 3. Implementation sequence

### Phase A — Lock the provider contract

- [ ] Google and Facebook are the only public registration/sign-in choices.
- [ ] No phone number, password, or SMS/OTP is required for a new social account.
- [ ] Preserve existing user IDs, roles, profiles, sessions and data.
- [ ] Keep existing legacy sign-in only as a controlled migration path for existing accounts; do not expose phone OTP as a required step in new social registration.
- [ ] Public signup may create only `customer` or `artisan`; never grant admin roles from provider claims.
- [ ] Admin access remains governed by the existing server-side role and owner-bootstrap controls.

**Exit:** approved API and account-linking contract documented.

### Phase B — Resolve identity schema safely (blocking)

- [ ] Inventory every `users.phone` read/write, type, index, rate-limit key, response, UI assumption and foreign-key dependency.
- [ ] Design an additive provider identity table, uniquely keyed by `(provider, provider_subject)`, with a foreign key to `users(id)`.
- [ ] Design nullable phone support without synthetic values, preserving uniqueness for non-null phone numbers and legacy OTP rows.
- [ ] Define social-account activation and role assignment without `phone_verified_at`.
- [ ] Prove the migration against a disposable database created from the complete migration chain and populated with representative legacy users, credentials, sessions, roles, artisan profiles, requests, messages and other dependent rows.
- [ ] Verify row preservation, foreign-key integrity, uniqueness, rollback/failure behavior and compatibility with legacy accounts.

**Exit:** isolated migration proof and regression evidence. No staging or production migration is part of this phase.

### Phase C — Backend provider integration

- [ ] Add typed Worker bindings for public Google/Facebook App IDs and server-only provider secrets where required.
- [ ] Implement Google Identity Services popup credential flow: frontend sends the Google ID token to the Worker; Worker verifies signature using Google's published JWKS and validates issuer, audience, expiry, nonce and `email_verified`.
- [ ] Do not invent a Google redirect URI for the popup flow. The configured JavaScript Origin is relevant; an OAuth redirect URI is not required for this selected GIS popup contract.
- [ ] Implement Facebook Login token verification server-side against Meta's token-debugging/Graph API contract, validating app ID, user ID, expiry and granted status. Never trust a client-supplied Facebook profile as proof of identity.
- [ ] Resolve provider identity to a stable internal user ID; prevent duplicate identities and unsafe email-only account linking.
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

- **BLOCKED:** safe nullable-phone / provider-identity migration design has not been proven against the complete D1 migration chain.
- **BLOCKED:** current user instruction keeps tests and other resource-consuming validation paused until explicitly authorized; migration proof cannot be claimed without that validation.
- **NOT STARTED:** Google and Facebook verification code, provider identity persistence, frontend buttons and real provider tests.
- **NOT AUTHORIZED:** production migration, production deployment, paid services or secret rotation.

Do not mark OAuth complete merely because Google Cloud accepts a JavaScript Origin or because a Client ID/Secret exists in Cloudflare.

## 6. Next single action

Prepare an isolated migration-proof harness and test the nullable-phone/provider-identity schema against the full migration chain, with representative dependent records. This is the first code/verification task to resume when the owner explicitly lifts the validation hold. After it passes, implement the provider identity persistence and Google verifier, then Facebook verifier, then frontend integration.
