# Tenant data inventory and classification

**Snapshot:** 2026-12-29  
**Source of truth:** `scripts/tenant-data-classification.json` and `scripts/table-ownership.json`. CI now requires every owned table to have exactly one explicit classification.

## Classification meanings

- `tenant-owned`: belongs to one organization and every query must constrain the organization ID. Only the organization workspace schema is currently in this class.
- `account-global`: identity, credentials, sessions or account-level state shared by one Amal account across its organization memberships. It is not a tenant boundary.
- `platform-global`: platform administration, moderation or feature control; never tenant-controlled.
- `shared-infrastructure`: event delivery, idempotency and consumer infrastructure. Tenant-aware events/keys must still carry tenant scope when processing tenant-owned work.
- `marketplace-not-tenant-isolated`: existing marketplace domain data. Existing user-level authorization does not prove organization isolation; do not store an enterprise tenant's private records here until a domain migration and negative tests are complete.

## Current classification

| Classification | Tables |
|---|---|
| Tenant-owned | organizations, organization_memberships, organization_oidc_providers, organization_audit_heads, organization_audit_events, organization_oidc_transactions, organization_work_orders, organization_work_order_comments, organization_invoices, organization_invoice_lines |
| Account-global | users, user_credentials, sessions, user_roles, verification_tokens, login_attempts, user_blocks, owner_bootstrap_lock, owner_bootstrap_audit, firebase_auth_attempts, auth_handoff_codes, external_identities |
| Platform-global | admin_actions_log, moderation_queue, feature_flags, reel_moderation_audit, reel_publication_audit, audit_events |
| Shared infrastructure | _outbox, _inbox, _outbox_dlq, _idempotency, notification_consumer_state |
| Marketplace not tenant-isolated | service_categories, service_items, catalog_search_fts, customer_profiles, customer_addresses, artisan_profiles, artisan_service_offerings, service_requests, request_artisans, quotes, service_orders, reviews, conversations, messages, conversation_mutes, notifications, reels, reels_feed, reel_interactions, reel_comments, reel_follows, reel_reports, media_assets, advertising_campaigns, advertising_creatives, advertising_events, advertising_event_rate_limits, customer_favorites, conversation_hidden, support_cases, support_case_messages, support_case_status_history, artisan_profile_review_history |

## Required next inventory pass

This is a table-level baseline, not proof that every access path is isolated. For every marketplace table, trace:
1. API routes and repository read/write paths.
2. Joins, nested resource IDs and authorization checks.
3. Scheduled jobs, queue consumers, outbox/inbox and retries.
4. Search documents/indexes, cache keys, idempotency keys and exports.
5. Media/object storage paths and signed URLs.
6. Deletion, retention, restore and audit behavior.

Classify each data path as global, account-private, platform-only or organization-private. If it becomes organization-private, add the organization key through a reviewed migration, update every access path, and add cross-tenant negative tests before accepting private tenant data.

## CI guard

`scripts/validate-architecture.ts` rejects missing/unknown classifications and rejects a new `tenant-owned` table unless it is owned by the organizations module and uses the organization namespace. This prevents silent schema growth without an explicit tenancy decision; it does not replace code-level isolation tests.
