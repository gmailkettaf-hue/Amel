# ADR-002: OTP Provider Boundary

- Status: Accepted for MVP development; production provider remains a release gate.
- Date: 2026-12-20
- Context: The production SMS provider must support delivery in Algeria, sender identity, delivery reporting, cost controls, and data-processing requirements. Those facts require vendor validation and cannot be assumed.
- Decision: Accounts depends on an OtpSender interface. Local development and isolated automated tests may use a deterministic fixed OTP. APP_ENV=test is reserved for local/isolated test execution only and must never be used by a remotely deployed environment (including loadtest); remote staging/loadtest/production environments must fail closed unless an explicitly approved, narrowly scoped bypass is configured. No production SMS vendor is selected in this ADR.
- Required before production: Select and verify an Algeria-capable provider, document credentials/secret bindings, delivery callbacks, retry policy, per-phone/IP limits, pricing, and failure handling in a superseding ADR.
- Consequences: Accounts can be implemented and tested without coupling domain logic to an SMS vendor. Production release remains blocked until the provider decision is recorded and implemented.
