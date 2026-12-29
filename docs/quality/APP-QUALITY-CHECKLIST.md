# Amal application quality checklist

Apply this checklist independently to Core, Customer, Artisan, Admin, Reels, Advertising and Community. Community must remain Firebase-free and keep its separate Worker and D1 boundary.

## Product behavior
- [ ] Primary user journey works from direct URL and in-app navigation.
- [ ] Browser back/forward and refresh preserve the intended route.
- [ ] Loading, empty, offline, expired-session, forbidden and server-error states are distinct.
- [ ] Forms preserve user input after recoverable failures.
- [ ] No silent catch suppresses authentication, network or data errors.
- [ ] Role-gated UI is only presentation; backend authorization is authoritative.

## Accessibility and localization
- [ ] Arabic RTL is correct; layout uses logical CSS properties.
- [ ] Controls have accessible names and keyboard operation.
- [ ] Focus is visible and restored after dialogs/menus.
- [ ] Escape closes dismissible overlays; reduced-motion preference is respected.

## Performance
- [ ] Route-level lazy loading is preserved.
- [ ] Images are responsive, dimensioned, lazy-loaded where appropriate and avoid layout shift.
- [ ] No unnecessary dependency or animation is introduced.
- [ ] Bundle size and route-level transfer are compared with the previous baseline.
- [ ] Mobile cold-load and key interaction timings are measured on a real device and constrained network.
- [ ] p75/p95 navigation and API latency are recorded where instrumentation exists.

## Reliability and security
- [ ] API calls use the shared authenticated client and request correlation ID.
- [ ] 401, 403, 404, 409, 429 and 5xx produce deliberate user states.
- [ ] No secret or sensitive token is logged or committed.
- [ ] User-owned resources are scoped server-side.
- [ ] E2E tests cover the main journey and at least one unauthorized case.

## Evidence required for sign-off
Record app, commit SHA, test command/run, device/browser, network profile, bundle report, known limitations and reviewer. Do not mark a checkbox complete without evidence.
