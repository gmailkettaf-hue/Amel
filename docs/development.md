# Local development

1. Install Node.js 22 and pnpm 9.15.0.
2. Run `pnpm install --frozen-lockfile` from the repository root.
3. Copy `apps/backend/.dev.vars.example` to `apps/backend/.dev.vars` and replace the placeholder with a random secret of at least 32 characters.
4. Start the backend with `pnpm dev:backend`.
5. Start the frontends with `pnpm dev:customer`, `pnpm dev:artisan`, or `pnpm dev:admin`.

The fixed OTP code `000000` is available only in `dev` and automated tests. It is never an acceptable production OTP delivery mechanism. Production and staging must use a verified SMS provider selected through an updated ADR-002.
