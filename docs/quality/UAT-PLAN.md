# AMAL User Acceptance Test Plan

**Status:** test plan prepared; no user acceptance session is claimed as completed by this document.  
**Target market:** Sétif Province, Algeria.  
**Release candidate:** record exact Git commit, Pages deployment IDs, Worker version and D1 environment before each run.

## 1. Test rules

- Use a dedicated staging environment and synthetic accounts/data.
- Never use production D1 for test setup, cleanup, or restore drills.
- Record device, OS/browser, viewport, network type, test account role, build commit, timestamp, result and evidence for every case.
- A test passes only when the expected result is observed in the running app and corresponding API/data state is confirmed where applicable.
- Mocks and unit tests do not count as real-user UAT.
- Do not use real phone numbers or personal data without informed consent.
- Do not enable SMS, video or other paid services as part of UAT without explicit cost approval.

## 2. Core acceptance matrix

| ID | Role | Scenario | Expected result | Evidence |
|---|---|---|---|---|
| CORE-01 | Guest | Open Core on mobile | Loads quickly; brand, RTL and app links are coherent | Screen recording + timings |
| CORE-02 | Guest | Navigate to Customer, Artisan, Reels, Advertising and Community | Same-tab navigation; no browser error/interstitial; back navigation works | Recording |
| CORE-03 | Guest | Open every direct app URL | App works without first visiting Core | URL + screenshot |
| CUS-01 | Customer | Browse categories and artisans | Correct category, profile and empty states | Screenshots |
| CUS-02 | Customer | Search by wilaya/commune | Results match filters; no false location claims | Search inputs/results |
| CUS-03 | Customer | Open artisan profile and contact/action controls | Profile data and allowed actions are correct | Recording |
| ART-01 | Artisan | Sign in and open workspace | Server-confirmed role; no client-side privilege escalation | API + recording |
| ART-02 | Artisan | Edit profile and availability | Owner can update only own profile; public view reflects saved state | Before/after |
| ART-03 | Artisan | Manage portfolio | Maximum 15 images enforced server-side; upload remains visibly unavailable until media release gate passes | API response |
| ART-04 | Artisan | Create Reel draft | Cannot create draft without an owned ready media asset | API response |
| ADM-01 | Admin | Open protected dashboard as admin | Admin-only access succeeds; unauthorized role is denied | API + recording |
| ADM-02 | Customer | Attempt admin URL/API | Denied server-side; no admin data leakage | HTTP status + screenshot |
| ADM-03 | Admin | Review reports and moderation queue | Decisions require permission and create audit evidence | Audit row |
| REEL-01 | Guest | Browse public Reels feed | Only published/approved items are returned | API response |
| REEL-02 | Customer | Like, comment, follow and report | Auth required; duplicate actions handled consistently | API + DB evidence |
| REEL-03 | Artisan | Upload/publish Reel | Run only after approved media provider and full pipeline are enabled; otherwise explicit unavailable state | Pipeline trace |
| ADV-01 | Admin | Review an advertising campaign | Approval/rejection permission and audit log enforced | Audit evidence |
| ADV-02 | Guest | View Core inventory | Only eligible approved campaigns render; no placeholder is misrepresented as a live ad | Screenshot + API |
| COM-01 | Member | Open Community and navigate between sections | Session and navigation remain coherent | Recording |
| AUTH-01 | User | Sign-in, sign-out, expired session | Correct session state and safe recovery | Recording + API |
| AUTH-02 | New user | Registration and email/provider verification | Only currently approved identity methods; no claim that SMS works | Provider result |
| PERF-01 | Guest | Cold-load on constrained mobile network | Record LCP, INP, CLS, transfer size and failures; compare to agreed budgets | Web Vitals export |
| SEC-01 | User | Change role or access another user's resource | Server denies unauthorized mutation | HTTP status + audit |
| PWA-01 | User | Install, update, offline fallback and rollback | Correct app identity; no stale cache or broken navigation | Device recording |

## 3. Device and network coverage

Minimum coverage before launch:
- Android: at least one current Chrome device and one lower-memory/older supported device.
- iOS: Safari on a supported iPhone, if iOS is in the release target.
- Desktop: Chromium-based browser and Firefox or Safari where supported.
- Network: stable Wi-Fi, mobile 4G, and throttled/weak connection simulation.

Performance budgets must be agreed before the run. Record real metrics; do not mark performance as passed based only on visual inspection.

## 4. Session record template

For each case record:

- Test ID:
- Date/time (local and UTC):
- Tester role (no personal details):
- Commit SHA:
- Pages deployment ID / Worker version:
- Device and OS:
- Browser/version:
- Network:
- Steps performed:
- Expected result:
- Actual result:
- Pass / Fail / Blocked:
- Evidence link(s):
- Defect issue:
- Retest commit and result:

## 5. Exit criteria

UAT is accepted only when:
1. All P0 and P1 cases are Pass or have a formally accepted release exception.
2. No open critical/high security defect remains.
3. Identity, role enforcement, moderation and data isolation are verified on live staging.
4. Media cases are either fully passed with an approved provider or explicitly marked Blocked and hidden from production UI.
5. At least one representative artisan and customer journey is completed on a real mobile device.
6. Evidence is stored and linked to the exact release candidate.
7. Product owner signs the UAT record.

**Current status:** Plan created. No testers, sessions, pass results, or user evidence are fabricated.
