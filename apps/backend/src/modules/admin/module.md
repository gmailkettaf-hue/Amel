# Admin
1. Purpose: moderation queue, auditable reports and case decisions.
2. Owned tables: admin_actions_log, moderation_queue, feature_flags.
3. Public API: registerAdminRoutes.
4. Commands/queries: create report, list moderation cases, assign/review/resolve/dismiss cases.
5. Events: Admin.ModerationReported, Admin.ModerationUpdated.
6. Dependencies: Accounts; other domain tables remain module-owned.
7. DoD: admin role, permission guards, bounded list and audit trail.


## Cross-module access audit — 2026-12-24

The current `admin.routes.ts` still contains direct SQL against Accounts-owned tables (`users`, `user_roles`), Advertising-owned `advertising_campaigns`, and Reels-owned `reels`. This conflicts with Constitution §2's module-ownership rule and the public-API-only boundary. These queries support Admin metrics and super-admin account management; they must be moved behind explicit public APIs owned by Accounts, Advertising, and Reels before the architecture boundary can be considered conformant. Do not treat Admin's operational role as an implicit exception. The source-only audit did not perform this refactor because it requires defining stable cross-module command/query contracts and atomic audit/event ownership.
