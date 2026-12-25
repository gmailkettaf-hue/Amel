# Messaging
1. Purpose: participant-only text conversations.
2. Owned tables: conversations, messages, conversation_mutes, conversation_hidden.
3. Public API: registerMessagingRoutes.
4. Commands/queries: list active conversations, hide/restore a conversation per participant, list hidden conversations, send messages, read history.
5. Events: Messaging.ConversationCreated (notifies the other participant) and Messaging.MessageSent (notifies the recipient).
6. Dependencies: Accounts, Requests, Artisans; global blocks remain in Accounts.
7. DoD: participant checks, block checks, bounded messages, Outbox.

## Authorization review — 2026-12-24

- Conversation history and message send verify that the current user is one of the conversation participants.
- Message send checks block relationships in both directions.
- Current route surface covers create/list/history/send and per-user hide/restore. Hiding affects only the caller's conversation list; it does not delete messages or affect the other participant. Hidden conversations can be listed and restored. Existing mute records remain a separate concern.


## Atomic block enforcement on send — 2026-12-24

- Sending a message now evaluates both block directions inside the same D1 batch as the message insert.
- If either participant has blocked the other, the insert changes zero rows, the conversation timestamp and `Messaging.MessageSent` Outbox event are not written, and the route returns 403.
- This removes the check-then-insert race where a block could be created after the route's separate preflight check but before message persistence.
- Runtime validation remains paused; no tests were run.


## Cross-module block guard exception — 2026-12-24

- Messaging performs a read-only `user_blocks` predicate in the message INSERT statement so both block directions are evaluated atomically with message persistence.
- Accounts remains the sole owner of block creation/removal and the `user_blocks` lifecycle. Messaging cannot mutate this table.
- This single source-level exception is registered with a rationale in `scripts/table-access-exceptions.json` and enforced by the architecture validator; it exists to prevent a check-then-insert race.
