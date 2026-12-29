# ADR-005: Provider-Neutral Media Preparation

- Status: Superseded by ADR-011 (2026-12-30).
- Original decision date: 2026-12-20.
- Superseding decision date: 2026-12-26.
- Supersedes: the implementation deferral in the original ADR-005. The historical decision remains recorded in the Decision Log.
- Approval: explicit user approval in the 2026-12-26 project conversation to prepare artisan media features without selecting or activating a storage provider.

## Context

Amal needs artisan-owned portfolio images and Reel publishing. The source already contains static portfolio records and social interactions, plus a legacy Mux-specific upload path. Those pieces do not constitute a provider-neutral, complete media lifecycle. At the time of this decision, the product owner had not selected a storage provider. This decision was superseded by ADR-011, which explicitly selects Cloudflare R2 for Reel video storage.

## Decision

1. Prepare provider-neutral media contracts and artisan UI; do not provision, bind, configure, or call any media provider during this phase.
2. An artisan account may have up to **15 portfolio images** and **one active free Reel** at a time. The Reel quota follows the existing Reels policy (D-012); expiry from distribution does not delete the owner's library item.
3. Keep the Artisan profile's image gallery and Reel publishing as distinct product capabilities. Portfolio video records must not be counted as Reels.
4. Store provider-independent media metadata and opaque object identifiers. Public delivery URLs are resolved by the future configured adapter; do not persist provider-specific URLs in domain records.
5. Define a storage adapter boundary so a later R2 integration can supply put, read/delivery, delete, and existence operations without changing Artisan/Reels domain logic. This provider-neutral contract was superseded for Reel video storage by ADR-011. Portfolio image storage remains a separate incomplete capability.
6. Upload stays unavailable until a provider adapter is configured and the complete media lifecycle is approved and verified. The UI must state this clearly; it must not simulate a successful upload.
7. The eventual lifecycle must cover authentication and ownership, MIME/signature and size validation, safe image/video processing, malware/content scanning where applicable, moderation before public distribution, private/quarantined staging, signed or controlled delivery, rate/size/quota enforcement, deletion and orphan cleanup, retention, audit, observability, and cost ceilings.
8. Enforce quotas server-side with atomic D1 operations, not only in the UI. Proposed initial per-file ceilings for later implementation: image 8 MiB; Reel 50 MiB. These are preparation defaults, not active upload acceptance limits until validation against platform constraints.
9. Never activate paid usage or exceed a provider's free allowance without explicit cost approval. Fail closed when the provider is absent, limits are reached, or usage cannot be established safely.

## Alternatives considered

- Select and provision R2 now: rejected because the owner has not selected a provider or authorized resource creation.
- Keep Mux: rejected as a default because it is provider-specific and no current decision authorizes it.
- Leave all media work deferred: rejected because the owner explicitly approved provider-neutral preparation and the Artisan UI.

## Compatibility and affected areas

- Artisan frontend: show separate preparation panels for one Reel and up to 15 portfolio images; keep existing portfolio interactions intact.
- Reels domain: preserve D-012's one-active-free-Reel policy and existing publication/moderation lifecycle.
- Backend: future media adapter and provider-neutral metadata contract; do not activate legacy Mux routes.
- Existing seeded portfolio records and interactions remain unchanged. No existing migration is rewritten or reapplied.

## Migration, rollback, and activation

- This preparation change must not create or alter production resources, apply migrations, create R2 buckets, add secrets/bindings, or enable Mux.
- Any future schema migration must be additive, tested against disposable/local D1, merged before an explicitly authorized environment migration, and retained in the repository.
- Rollback of the preparation UI/docs is a normal code revert. Provider activation is a separate decision and deployment with explicit cost approval.

## Acceptance boundary

This ADR approves preparation only. It does not claim that upload, processing, playback, moderation automation, or storage is implemented or production-ready. The remaining provider-specific integration and end-to-end verification are explicit future work.
