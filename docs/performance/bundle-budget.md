# Frontend bundle budget

CI measures the sum of gzip-compressed JavaScript assets after the full workspace build.

- Maximum per app: 512 KiB gzip JavaScript.
- Apps measured: Core, Customer, Artisan, Admin, Reels, Advertising and Community.
- CSS and media are not included in this JavaScript budget.
- The CI output is the per-commit measurement; a passing budget is not a substitute for real-device performance acceptance.

Cold-start time and API p95 latency are **not measured** by this build-size check. They remain release evidence items and must not be reported as verified until measured in a controlled staging run.
