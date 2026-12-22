# AMAL BRAIN

## 1. Purpose and ownership

AMAL BRAIN is the coordination layer between independent application capabilities. It discovers and invokes explicitly configured MCP tools while preserving each application as the owner of its business rules, authorization, data, and mutations.

BRAIN is not AMAL CORE's user interface, is not a business domain, and does not replace application services. The first implementation is a logical module inside the existing backend Worker; it does not create another Worker, database, queue, or paid service.

## 2. Owned database tables

None. BRAIN has no business data and performs no direct SQL.

## 3. Public API exports

- registerBrainRoutes
- BrainMcpGateway
- McpHttpClient

HTTP endpoints:
- GET /api/v1/brain/tools: list tools from configured MCP servers.
- POST /api/v1/brain/tools/call: invoke one fully qualified tool name.

## 4. Commands and queries

BRAIN forwards a caller's existing bearer token to the configured MCP server. The destination server remains responsible for rechecking account status, roles, permissions, ownership, input validation, and domain invariants.

The initial gateway supports a configured Reels MCP endpoint through the optional REELS_MCP_URL binding. If it is absent, no Reels server is considered available. Callers cannot provide or override server URLs.

## 5. Domain events

None. BRAIN does not own domain state and does not publish business events.

## 6. Dependencies and allowed cross-module calls

- Uses the Accounts authentication middleware for the public gateway routes.
- Communicates with application capabilities through MCP Streamable HTTP.
- Does not import another business module's repositories or services.
- Does not access application tables or expose generic SQL tools.
- Does not embed an LLM, model key, paid AI provider, or autonomous tool-selection policy.
- MCP server endpoints are configuration-owned, HTTPS-only, and never supplied by request input.

## 7. Test plan and Definition of Done

- Verify MCP initialization, initialized notification, protocol header, tool listing, and tool calls.
- Verify bearer-token forwarding and strict HTTPS endpoint validation.
- Verify unavailable/unknown tools fail closed without leaking remote error details.
- Verify architecture validation, backend tests, typecheck, lint, and all-workspace build on the exact commit.
- No production endpoint or binding is configured by this change.
