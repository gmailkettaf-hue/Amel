# Messaging
1. Purpose: participant-only text conversations.
2. Owned tables: conversations, messages, conversation_mutes.
3. Public API: registerMessagingRoutes.
4. Commands/queries: list conversations, send messages, read history.
5. Events: Messaging.ConversationCreated (notifies the other participant) and Messaging.MessageSent (notifies the recipient).
6. Dependencies: Accounts, Requests, Artisans; global blocks remain in Accounts.
7. DoD: participant checks, block checks, bounded messages, Outbox.

## Authorization review — 2026-12-24

- Conversation history and message send verify that the current user is one of the conversation participants.
- Message send checks block relationships in both directions.
- Current route surface covers create/list/history/send. Per-user conversation hide/mute/delete semantics are not represented by these routes and must not be claimed as complete without an explicit product contract.
