# Amal observability baseline — 2026-12-29

## Configuration applied

Cloudflare account plan was read as **Free**, status **normal**, with a daily observability allowance of **500,000,000 bytes** and seven-day retention. On Free, Cloudflare stops ingesting at the daily limit until the next UTC reset; it does not bill overage ingestion. No plan upgrade, paid add-on or external export destination was enabled.

The following Workers now have observability enabled:
- `amal-backend-staging`
- `amal-community-backend-staging`
- `amal-backend-loadtest` (isolated loadtest D1, APP_ENV=test)

Settings:
- Request/log/trace sampling: 5%.
- Logs and traces: enabled and persisted.
- Invocation logs: disabled.
- Real-time Issues: enabled.
- Query-string redaction: enabled.
- Production Workers: unchanged; observability remains disabled.

These settings are also declared in the matching Wrangler environment configuration so future Staging deployments preserve them.

## First sampled query

A query covering 2026-12-29 10:00–10:15 UTC across the three Workers returned no sampled events, including no sampled HTTP 5xx events.

**Interpretation:** this does not establish zero traffic or zero errors. At 5% sampling, the interval produced no event rows, so there is not yet a usable traffic, latency, or error-rate baseline.

## Historical loadtest issue

Cloudflare's issue group for `amal-backend-loadtest` reports `HttpServerError · HTTP 500`, with 20,775 grouped occurrences:
- First observed: 2026-12-22 03:39:52 UTC.
- Last observed: 2026-12-22 03:43:31 UTC.
- Individual occurrence endpoint: currently returns no records.
- Current issue status: active in the issue index, but its last-observed timestamp is historical.

This is not evidence of a current 2026-12-29 failure. Do not mark it resolved without a fresh observation or verified reproduction and root-cause analysis.

## Remaining work

1. Generate controlled, non-production Staging traffic and capture a useful sampled baseline.
2. Record request volume, error rate, p95/p99 latency, CPU and D1 latency for representative journeys.
3. Define SLOs and thresholds.
4. Configure approved alert delivery and assign an on-call owner.
5. Keep Production telemetry disabled until a separate cost/privacy review approves its settings.
6. Do not enable paid Logpush, external destinations or other add-ons without explicit cost approval.


## Existing recovery and performance evidence

- Staging disposable-D1 restore: [run 51447051974](https://github.com/gmailkettaf-hue/Amel/actions/runs/51447051974), success on 2026-12-23; current Staging migration 0046 is newer and requires a rerun.
- Production disposable-D1 restore: [run 51447324955](https://github.com/gmailkettaf-hue/Amel/actions/runs/51447324955), success on 2026-12-23; the dependent Production deploy job was skipped.
- Isolated transaction functional smoke: [run 51446802923](https://github.com/gmailkettaf-hue/Amel/actions/runs/51446802923), 1 VU / 1 iteration, 19/19 checks, HTTP request p95 610 ms and full-flow 5.265 seconds. This is not a load test.
- Earlier run 51439330818 failed its previous 5-second full-flow threshold at 7.459 seconds. The later passing run used a 10-second threshold; do not interpret that as a performance improvement.
