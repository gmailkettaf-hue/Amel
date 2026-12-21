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

## Browser smoke tests

`pnpm test:e2e` starts all three applications concurrently and checks their Arabic RTL entry points:

- Customer: `http://127.0.0.1:4173`
- Artisan: `http://127.0.0.1:4174`
- Admin: `http://127.0.0.1:4175`

The Playwright projects are isolated by app, so each smoke test runs against its matching application rather than accidentally testing the customer shell three times.
