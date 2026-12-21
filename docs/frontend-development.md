# Frontend API configuration

The three Vite applications use the shared `@amal/ui` API client.

## Local development

Start the Worker on its default local port (`8787`) and start any frontend app:

- `pnpm dev:backend`
- `pnpm dev:customer`
- `pnpm dev:artisan`
- `pnpm dev:admin`

Each Vite development server proxies `/api/*` to `http://127.0.0.1:8787`. The browser therefore uses same-origin API paths and does not need a hard-coded localhost API URL.

## Hosted environments

Set `VITE_API_BASE_URL` at frontend build time when the API is hosted on a different origin, for example the HTTPS origin of the deployed Worker. The value must be an origin or base URL without a trailing slash.

When the frontend and API share an origin and `/api/*` is routed to the Worker, leave `VITE_API_BASE_URL` unset. The client defaults to relative `/api/*` requests.

Do not put secrets in `VITE_*` variables: Vite embeds them in the browser bundle.

## Browser tests

`pnpm test:e2e` starts all three applications concurrently:

- Customer: `http://127.0.0.1:4173`
- Artisan: `http://127.0.0.1:4174`
- Admin: `http://127.0.0.1:4175`

The suite checks each Arabic RTL entry point and includes browser-level workflow checks for customer artisan search and artisan phone-verification registration. API responses in these workflow tests are intercepted by Playwright, so they verify frontend behavior without requiring a provisioned remote API or sending real OTP messages. Backend API behavior remains covered by the Worker integration tests.


## Service execution workflow

The artisan workspace loads the authenticated user's service orders from `GET /api/v1/services/me` and allows the assigned artisan to start an accepted service through `PATCH /api/v1/services/:id/status` with `in_progress`. The customer workspace also lists the service orders associated with the authenticated customer and displays their current status and latest update. These screens call the backend workflow; they do not implement service-state business rules in the frontend.


The customer can confirm completion of an in-progress service. Once completed, the workspace offers a 1–5 star review with an optional comment. Submitted reviews are retrieved from the customer-scoped `GET /api/v1/reviews/me` endpoint so the interface does not invite duplicate reviews after a reload.


## Participant messaging

After a customer accepts an artisan quote, the customer can create or reopen the request conversation with `POST /api/v1/conversations`. Both customer and artisan workspaces list their participant-scoped conversations with `GET /api/v1/conversations`, load the latest messages with `GET /api/v1/conversations/:id/messages`, and send bounded text messages with `POST /api/v1/conversations/:id/messages`. The backend enforces conversation participation and blocks before accepting a message; the frontend does not treat a conversation ID as authorization.


## In-app notification center

Customer, artisan, and admin workspaces load their own notifications from `GET /api/v1/notifications`. Unread items are visually distinguished and can be marked read with `PATCH /api/v1/notifications/:id/read`. Both endpoints are authenticated and scoped by the backend to the current user; the client only updates its local unread indicator after the PATCH succeeds.


## Stage 6 interface completion

The customer directory supports filtering by service category, commune and free-text query; an explicit empty-result state distinguishes an empty search from the initial page. The artisan workspace exposes the profile availability switch backed by `PATCH /api/v1/artisans/me`, supports commune filtering of open requests, and publishes service-offering price bounds through the existing Artisans API contract. The admin workspace provides moderation status totals and client-side search over the bounded moderation queue returned by the API. These controls are presentation and request orchestration only; authorization, validation and state transitions remain enforced by the Worker.

All three workspaces retain Arabic RTL layouts, responsive small-screen behavior, visible keyboard focus, and live regions for asynchronous errors/status. OTP provider integration remains deferred; the frontend registration flow continues to depend on the backend verification contract and is not evidence of production SMS delivery.
