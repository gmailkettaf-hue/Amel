# Organizations module

## Responsibility
Owns organization records, organization membership, organization-specific OIDC provider metadata, external identity links, and the organization's append-only audit chain.

## Security boundaries
- Organization membership is resolved server-side from D1 for every organization-scoped request.
- Organization identifiers supplied by clients are not authorization evidence.
- System roles and organization roles are separate. Organization owners cannot grant system administrator privileges.
- OIDC providers are disabled by default. Provider metadata does not implement or enable an OIDC login flow.
- Audit events are append-only in D1 and linked by SHA-256 hashes. This is tamper-evident within the database, not immutable external retention.

## Current scope limitation
The module currently creates organizations, lists memberships, checks organization context, and reads/verifies audit history. Existing marketplace modules have not yet been fully tenant-scoped. Do not treat the presence of this module as end-to-end multi-tenancy or enterprise readiness.

## Data ownership
See scripts/table-ownership.json for the canonical table ownership registry.
