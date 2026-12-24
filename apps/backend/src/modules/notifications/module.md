# Notifications

1. Purpose: durable in-app notifications from domain events.
2. Owned tables: `notifications`, `notification_consumer_state`.
3. Public API: `registerNotificationRoutes` and `consumeOutboxNotifications`.
4. Commands/queries: list own notifications, return exact unread count, and mark own notifications read.
5. Events: consumes domain events from the shared Outbox.
6. Recipient contract: producers set an explicit non-empty `recipientId` for targeted events. Quote submission targets the customer; quote decisions and newly created service orders target the artisan; service status changes target the other participant. Conversation creation is the only derived-recipient event and targets the participant who did not create it (`createdById` determines the other participant). Events without an explicit recipient or this recognized conversation contract are acknowledged without creating a notification. Generic `customerId`/`userId` fallback is intentionally not used because it can generate self-notifications for unrelated domain events.
7. Reliability: event IDs are unique in the notifications table, consumption uses bounded batches, and notification reads are scoped to the authenticated user.
8. Dependencies: shared Outbox and Accounts.
9. DoD: idempotent consumption, bounded batches, recipient isolation and retention.
