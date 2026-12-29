# Migration 0044 — OIDC transaction state

## Change
Adds encrypted OIDC client-secret ciphertext storage and short-lived, single-use, organization-bound login/link transactions. Triggers protect pending transaction fields and prevent reuse.

## Rollout
- Apply after migrations 0042 and 0043.
- Keep all OIDC providers disabled by default.
- Configure the OIDC encryption key and callback/return URLs only through approved deployment secrets and exact allowlisted origins.
- Verify state, nonce, PKCE, issuer, audience, authorized-party, JWKS signature and expiry checks with a test identity provider before any pilot.

## Rollback / recovery
Disable the affected OIDC provider and revert the Worker code if login/linking fails. Retain the schema and transaction evidence; do not drop the column or transaction table as an automatic rollback. Revoke and rotate provider credentials through the identity provider and deployment secret process if exposure is suspected. Expired transactions may be cleaned only under the documented retention policy; active pending transactions must not be deleted.

## Data and compatibility
No OIDC provider is activated by this migration. The encryption key is not stored in D1. Changing the encryption key without a controlled re-encryption or provider reconfiguration plan can make stored ciphertext unusable.
