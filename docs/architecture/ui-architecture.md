# AMAL UI Architecture

## Ownership boundaries

- `shared/ui` is the single source of truth for design tokens, shared visual primitives, navigation/auth UI, typography, spacing, radii, shadows, and semantic colors.
- `apps/amal` owns only the unified application shell: Core launcher, global shell chrome, route composition, and the ordered shell stylesheet entry point.
- Each capability workspace (`customer`, `artisan`, `organization`, `reels`, `community`, `advertising`, `admin`) owns its feature screens and feature-specific styles. It must not redefine the platform palette.
- Workspace styles are loaded on demand by `workspace-loader.tsx` and scoped to the active `data-amal-workspace` root. A workspace must not leak selectors into another workspace.

## CSS entry points and order

1. `@amal/ui/design-system.css` loads the shared font, canonical tokens, then shared UI component rules.
2. `apps/amal/src/styles/index.css` loads the Core shell layers in explicit order: base, forms, workspace shell, launcher, and final green-glass theme.
3. `UnifiedWorkspace` loads only the selected feature's CSS lazily and scopes it to that feature root.

Do not add direct stylesheet imports to `main.tsx` beyond these two entry points. Do not import one workspace's stylesheet from another workspace.

## Token contract

Use semantic tokens such as `--amal-color-brand`, `--amal-color-text`, `--amal-color-surface`, `--amal-color-border`, `--amal-glass`, `--amal-space-*`, and `--amal-radius-*`. Avoid hard-coded brand colors and duplicate token declarations. The platform identity is mint/green glass with white surfaces; blue is not a brand color.

## Engineering constraints

- One SPA and one origin/session; this is a modular monolith, not micro-frontends.
- Keep feature boundaries independent and lazy-loaded.
- Shared UI may contain presentation primitives and contracts only; business rules stay in their owning feature/backend.
- Prefer a small explicit stylesheet entry point over runtime CSS frameworks, generated style systems, or extra dependencies.
- Keep RTL, keyboard focus, reduced motion/transparency, and mobile safe-area behavior in shared contracts.
