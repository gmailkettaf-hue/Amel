# AMAL — Stage 7: Type Safety and External Data Validation

- **Date:** 2026-12-31
- **Status:** Targeted source hardening implemented; stage remains open pending broader module-boundary review.
- **Branch:** `main` only.
- **Validation policy:** No tests, typecheck, lint, architecture validation, build, E2E, CI, deployment, DB, secrets, or infrastructure operations were run.

## Implemented

1. **OIDC provider boundary**
   - Discovery metadata is read as `unknown`, structurally checked, and only then converted to the internal discovery shape.
   - JWT header and claims JSON must be objects with validated field types; unsupported critical extensions are rejected.
   - JWKS document and key entries are validated before key selection.
   - `exp`, `iat`, and optional `nbf` must be safe integer timestamps; email length is bounded.
   - Added source test for malformed discovery metadata (not executed).

2. **Google and Facebook identity providers**
   - Google JWKS response is checked as an object containing validated JWK entries.
   - Google JWT header/claim JSON is narrowed from `unknown` before signature and claim checks.
   - Facebook debug-token and profile responses are shape-checked before identity fields are used.

3. **Firebase identity provider**
   - Firebase JWKS and account lookup responses are shape-checked.
   - Firebase JWT header and claims are narrowed from `unknown` before signature and identity checks.
   - Numeric time claims must be safe integers.
   - Added a test for non-object JWT claim JSON (not executed).

4. **Community backend**
   - The account service response is checked before populating authenticated community context.
   - Persisted post role/media JSON is parsed defensively and validated against bounded Zod array schemas; malformed stored values degrade to empty arrays rather than failing the whole feed.

5. **Customer request draft**
   - Persisted browser draft JSON is treated as `unknown`; non-object and malformed data safely fall back to an empty draft.
   - Added test coverage for malformed/non-object drafts (not executed).

6. **Paddle checkout response**
   - Provider response is validated with a Zod schema before transaction and checkout URL fields are consumed.
   - Incomplete checkout responses retain the existing incomplete-response path; checkout URLs must be HTTPS.

7. **Paddle webhook**
   - Existing source already parses raw JSON as `unknown` and validates it through `paddleEventSchema.safeParse`; no duplicate schema layer was added.

8. **Shared UI API error handling**
   - Error response JSON is now treated as `unknown`; only non-empty string `detail/title/message` fields are surfaced. Arrays, primitives, and malformed JSON safely retain the existing fallback message.

9. **Organization audit verification**
   - Existing audit-chain verification already parses stored payload JSON as `unknown`, rejects malformed JSON, and hashes its canonical representation; no redundant cast or parser was added.

## Deliberately not blanket-converted

- Generic `api<T>` response typing remains a caller-owned contract; replacing it with broad `unknown` everywhere without endpoint DTO schemas would create noise and duplicate types.
- Database idempotency replay JSON and module-specific route DTO casts still need a bounded module-by-module review.
- Existing auth/session UI flows and additional backend modules have remaining unchecked assumptions; they are not claimed as completed by this batch.

## Exit status

**Stage 7 is not closed.** The high-risk external identity-provider and payment-provider boundaries listed above have stronger runtime shape validation, but the planned full module-boundary and API DTO review is not complete. Continue Stage 7 rather than claiming a repository-wide type-safety result.

No automated validation was executed under the active prohibition.
