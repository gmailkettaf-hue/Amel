# AMAL BRAIN — Architecture and Delivery Boundary

## Purpose

AMAL BRAIN is the coordination layer for application capabilities. AMAL CORE remains the user-facing launcher/presentation interface. The two names represent different responsibilities:

- BRAIN: discovers and invokes bounded capabilities exposed by applications through MCP.
- CORE: renders the approved landing interface and navigates users to independent applications.
- Applications: retain their own domain logic, authorization, data ownership, APIs, and tests.
- DISPLAY: remains deferred; if introduced later, it is a presentation-only client.

## Runtime placement

The first implementation is a separately owned backend module inside the current Hono Worker and monorepo. It does not add a Worker, database, queue, service binding, paid plan, or model provider. This keeps the current Modular Monolith operational model while making the coordinator's code and contracts independently maintainable.

The module can be extracted behind a stable contract only when measured deployment, scaling, security, or operational requirements justify separate infrastructure.

## Deterministic coordination\n\nBRAIN is not an AI engine. It does not interpret natural-language goals, generate plans, or autonomously decide business actions. It discovers explicitly configured tools and invokes only the requested, validated capability. Any workflow policy remains explicit application code, while each owning application enforces its own authorization and business invariants.\n\n## MCP boundary

1. Each application exposes only bounded MCP tools that call its own public services.
2. BRAIN connects only to server endpoints configured by the deployment environment; request input cannot supply an endpoint.
3. BRAIN forwards the caller's bearer token. The target application must independently validate the token and enforce its current role, permission, ownership, and domain rules.
4. Tool names are qualified by the owning application (for example, reels.feed).
5. BRAIN does not expose database, arbitrary HTTP, shell, filesystem, or unrestricted mutation tools.
6. The initial implementation supports a configured Reels MCP endpoint through REELS_MCP_URL. No endpoint is configured or activated by this change.
7. AMAL BRAIN v1 uses no AI model, AI agent, model provider, or model API key. Coordination is deterministic application code using explicit rules and MCP contracts; AI is intentionally excluded to avoid unnecessary complexity, cost, and operational dependencies.

## Failure isolation

- A missing or unavailable MCP server is reported as unavailable; it does not stop the backend or other application routes.
- An unknown tool is rejected.
- Upstream errors are sanitized at the BRAIN boundary.
- BRAIN never becomes a required path for users to open independent applications directly.

## Verification

The module's tests cover MCP handshake, tool discovery, tool invocation, bearer forwarding, endpoint validation, duplicate server rejection, and unavailable-server behavior. Exact-head CI is still required before considering this code verified.
