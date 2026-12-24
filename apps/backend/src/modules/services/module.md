# Services
1. Purpose: lifecycle of accepted service orders.
2. Owned tables: service_orders.
3. Public API: registerServiceRoutes.
4. Commands/queries: list participant orders and change status.
5. Events: Services.StatusChanged.
6. Dependencies: Requests and Quotes.
7. DoD: participant authorization, lifecycle validation, Outbox.
8. Status mutations require `Idempotency-Key` (ULID), scoped to the authenticated participant and service operation, with a 24-hour replay window.


## Idempotency regression coverage — 2026-12-24

- The shared Quotes transaction integration test now continues through the created service order lifecycle: artisan starts the service, customer completes it, and repeating each identical keyed request replays the original 204 response.
- The source assertions verify the persisted lifecycle state and exactly one Services.StatusChanged Outbox event per successful transition.
- Test source added; execution remains paused under the repository validation hold.
