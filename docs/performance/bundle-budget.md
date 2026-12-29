# Frontend bundle budget

CI measures the sum of gzip-compressed JavaScript assets after the full workspace build and Wrangler dry-run bundles.

- Maximum per frontend app: 512 KiB gzip JavaScript.
- Maximum per Worker bundle: 1 MiB gzip JavaScript.
- Workers measured: backend default, staging, production build variants, and Community backend.
- Frontend apps measured: Core, Customer, Artisan, Admin, Reels, Advertising and Community.
- CSS and media are not included in this JavaScript budget.
- The CI output is the per-commit measurement; a passing budget is not a substitute for real-device performance acceptance.

Cold-start time and API p95 latency are **not measured** by this build-size check. They remain release evidence items and must not be reported as verified until measured in a controlled staging run.

## Measured CI baseline

Measured on branch commit 4aca243ebd59714b22f8ae62aa275c899ea9bd04, CI run 52470627977 (success), using gzip-compressed JavaScript output:

| Artifact | Measured | Budget |
|---|---:|---:|
| Core | 143.4 KiB | 512 KiB |
| Customer | 81.8 KiB | 512 KiB |
| Artisan | 64.0 KiB | 512 KiB |
| Admin | 66.1 KiB | 512 KiB |
| Reels | 52.8 KiB | 512 KiB |
| Advertising | 52.8 KiB | 512 KiB |
| Community | 51.5 KiB | 512 KiB |
| Backend default | 188.1 KiB | 1 MiB |
| Backend staging | 188.1 KiB | 1 MiB |
| Backend production build | 188.1 KiB | 1 MiB |
| Community backend | 140.3 KiB | 1 MiB |

These are post-change measurements only; no pre-change baseline was captured. Cold-start time and API p95 latency remain **not measured**.
