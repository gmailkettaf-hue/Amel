# Notifications
1. Purpose: durable in-app notifications from domain events.
2. Owned tables: notifications, notification_consumer_state.
3. Public API: registerNotificationRoutes and consumeOutboxNotifications.
4. Commands/queries: list and mark own notifications read.
5. Events: consumes domain events from the shared Outbox.
6. Dependencies: shared Outbox and Accounts.
7. DoD: idempotent consumption, bounded batches, recipient isolation and retention.