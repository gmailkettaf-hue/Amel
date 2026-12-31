# AMAL — Stage 7: Type Safety and External Data Validation

- **Date:** 2026-12-31
- **Status:** COMPLETED — source-level type-safety and serialized-boundary review closed; automated validation intentionally not run.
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

## Additional implementation and review completed

10. **Idempotency persistence boundary**
    - D1 idempotency rows are now read as `unknown` and checked against a Zod record schema before use.
    - Stored replay JSON is parsed as `unknown`, then validated against endpoint-specific response schemas for request creation, quote submission, and message creation.
    - No-body 204 replays now require both the expected status and the serialized `null` response. Malformed JSON, unexpected response shapes, and mismatched statuses fail closed with a conflict error.
    - The same checks cover concurrent replay paths in requests, quotes, messaging, and service status transitions.

11. **Firebase and advertising token boundaries**
    - Firebase JWT claims and account lookup entries now use explicit type guards; the remaining casts were removed.
    - Firebase `validSince` must be a numeric safe-integer string; malformed revocation metadata is rejected instead of silently ignored.
    - Advertising tracking token JSON is decoded as `unknown` and narrowed before its signature-verified payload is returned.

12. **Social provider claims**
    - Google time claims and Facebook expiry metadata require safe integers.
    - Google subject/email and Facebook profile identity fields have explicit length bounds before use.

- OIDC optional audience, authorized-party, email, verification and display-name claims are now rejected when their runtime shapes are malformed.

13. **Serialized-boundary review**
    - Reviewed production JSON parsing sites for OIDC, Google, Facebook, Firebase, Paddle webhook/checkout, Community persisted post fields, notification outbox metadata/payload, organization audit payloads, customer request drafts, and idempotency replay records.
    - Existing validated boundaries were retained without adding duplicate schemas or dependencies.
    - Route input casts that immediately follow `validateInput(schema)` remain narrow assertions tied to the validated schema contract; no blanket `any` conversion was introduced.
    - Cross-module ownership continues to use the public module exports/contracts documented in the Stage 3 architecture plan; no private repository imports were added.

## Exit status

**Stage 7 is closed at source level.** External JSON and token payloads in the reviewed high-risk boundaries are narrowed before use; persisted idempotency responses are schema-validated; the remaining route input assertions are directly paired with the middleware schema that validates them.

This closure does not claim runtime correctness or successful compilation. No automated validation was executed under the active prohibition.
