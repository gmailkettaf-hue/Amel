# AMAL Custom Domain Runbook

**Current state checked:** the seven AMAL Pages projects have no custom domain attached in the inspected Cloudflare account. Current production URLs use `pages.dev`. No DNS zone was present in the connected Cloudflare account during the check.

## 1. Domain prerequisite

A custom domain must be owned or controlled by the project owner. Do not guess, purchase, register, or attach a domain without an explicit domain name and proof of control. This runbook does not create a paid domain purchase or DNS change.

Suggested hostnames after the owner supplies a domain:
- `www.<owned-domain>` or `<owned-domain>` → Core
- `customer.<owned-domain>` → Customer
- `artisan.<owned-domain>` → Artisan
- `admin.<owned-domain>` → Admin
- `reels.<owned-domain>` → Reels
- `ads.<owned-domain>` → Advertising
- `community.<owned-domain>` → Community

The exact naming plan must be approved before DNS is changed.

## 2. Cloudflare Pages setup

For each Pages project:
1. Confirm the domain is active in the correct Cloudflare account/zone.
2. Open Workers & Pages → project → Custom domains.
3. Add the exact hostname to the matching Pages project.
4. Follow Cloudflare's DNS instructions; do not create conflicting CNAME/A records manually.
5. Wait for certificate issuance and verify HTTPS.
6. Confirm the hostname is attached to the intended Pages project and production branch.
7. Test direct navigation, same-tab app handoff, refresh/deep links and back navigation.

## 3. Application configuration

After the final hostname list is approved:
- Add each production origin to backend `CORS_ALLOWED_ORIGINS`.
- Update app URLs injected by GitHub Actions (Core URLs and cross-app links).
- Update Firebase authorized domains and OAuth redirect/origin allowlists where required.
- Update Paddle allowed domains/checkout settings only if relevant to the approved subscription flow.
- Update privacy notice, terms, demo scripts and operational runbooks.
- Keep `pages.dev` origins as a controlled fallback until custom-domain UAT passes.

## 4. Acceptance checks

- DNS resolves to the intended Pages project.
- TLS certificate is valid and auto-renewal is managed.
- No mixed-content requests.
- CORS preflight succeeds for each trusted app origin and rejects an untrusted origin.
- Auth sign-in/redirect/verification/reset flows work on the custom hostname.
- All seven app links remain same-tab and return navigation works.
- PWA manifest, icons, service worker scope and install identity match each app.
- Security headers, cookies and callback URLs are correct.
- Production and staging hostnames remain distinct.

## 5. Rollback

If a hostname causes errors, remove it from the Pages project only after restoring the known-good pages.dev entry point. Revert app URL/CORS/auth allowlist changes through a reviewed commit. Do not delete the DNS zone or unrelated records.

**Blocked:** domain name and proof of ownership/control have not been supplied. No custom domain was configured in this change.
