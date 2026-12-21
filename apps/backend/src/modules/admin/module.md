# Admin
1. Purpose: minimal moderation queue and auditable reports.
2. Owned tables: admin_actions_log, moderation_queue, feature_flags.
3. Public API: registerAdminRoutes.
4. Commands/queries: create report and list pending reports.
5. Events: Admin.ModerationReported.
6. Dependencies: Accounts; other domain tables remain module-owned.
7. DoD: admin role, permission guards, bounded list and audit trail.