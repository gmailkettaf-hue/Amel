# AMAL — Buyer Demo Storyboard

**Purpose:** a truthful 3–4 minute product walkthrough for a prospective technology buyer.  
**Status:** storyboard and capture checklist only; no recording or screenshots are claimed to exist.

## Capture rules

- Capture the current deployed release only after smoke tests.
- Record the exact commit, deployment IDs, Worker version and date in the video description.
- Use synthetic accounts and non-sensitive sample data.
- Never show secret values, personal phone numbers, real addresses, API tokens, private admin identifiers or real customer data.
- Do not stage fake users, fake payment success, fake media processing or fabricated metrics.
- If a feature is blocked, show the disabled state and explain the dependency rather than simulating success.
- Use a mobile viewport first; keep the product in Arabic RTL. Add English subtitles only if needed for the buyer.

## Shot list

| Time | Screen / action | Narration | Proof to capture |
|---|---|---|---|
| 0:00–0:20 | AMAL Core home | Introduce AMAL as a Sétif-first services marketplace | Full-screen mobile capture |
| 0:20–0:45 | Navigate Core → Customer → Artisan | Show coherent identity and same-tab handoff between independent apps | Uncut navigation |
| 0:45–1:20 | Customer browse categories and open artisan profile | Explain discovery, profile and service context | Search and profile states |
| 1:20–1:50 | Artisan workspace | Show profile management and availability | Owner-only profile view |
| 1:50–2:20 | Reels feed and moderation state | Explain Reels domain and publication approval; explicitly state media upload is gated if still disabled | Feed + unavailable/gated upload state |
| 2:20–2:45 | Admin dashboard | Show protected administration and moderation/audit flow | Admin session and audit event |
| 2:45–3:10 | Advertising | Show campaign management and approved inventory only | Campaign status and Core inventory |
| 3:10–3:35 | Engineering handover | Explain monorepo, backend, D1, tests and release gates | Architecture diagram + CI link |
| 3:35–4:00 | Closing | State current status: technical asset, not proven revenue traction | Known-gaps slide |

## Required assets

- 1080×1920 mobile recording, plus optional 1920×1080 desktop cut.
- A clean synthetic demo account for each role.
- A static architecture diagram derived from current source.
- A one-page status slide: implemented / partial / blocked.
- Captions in Arabic and English.
- A text transcript and list of known limitations.

## Acceptance before publishing

- Confirm every URL resolves.
- Confirm all app transitions complete without an error page.
- Confirm no private data or secrets appear.
- Confirm claims in narration match the current code and live environment.
- Confirm video does not imply live uploads, SMS, payments, users or revenue when those are not verified.
- Attach final video, screenshots and transcript to the release evidence pack.

## Suggested buyer-facing wording

“AMAL is a modular-monolith marketplace foundation for local services and artisans, initially focused on Sétif. The codebase includes independently built product surfaces, a shared Cloudflare backend, D1 data layer, automated quality workflows and architecture documentation. Media activation, legal approval, real-user acceptance and commercial traction are presented separately as release gates.”
