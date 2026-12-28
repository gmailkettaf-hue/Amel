# Optional Product Brief — Jobs & Recruitment

**Status:** product brief only. Jobs & Recruitment is not implemented in the current backend inventory and is not part of the current launch-critical scope.

## 1. Purpose

Allow organizations, workshops and eligible artisans to publish job opportunities and receive applications from candidates in the local market. Keep this domain separate from service requests/quotes and from advertising campaigns.

## 2. Roles

- Employer: verified account permitted to publish vacancies.
- Candidate: customer/artisan account permitted to create a candidate profile and apply.
- Moderator/Admin: reviews reports, removes abusive listings and audits moderation actions.

Roles and permissions are granted server-side only. Do not introduce self-assignable employer/admin privileges.

## 3. MVP capabilities (future phase)

1. Employer profile and verification status.
2. Create, edit, pause, close and archive a job listing.
3. Listing fields: title, description, occupation/category, wilaya/commune, work arrangement, contract type, experience, skills, application deadline and contact/application method.
4. Search/filter by category, location, employment type and freshness.
5. Candidate application with consent and minimal profile/CV attachment only after a secure file lifecycle exists.
6. Employer application inbox and status changes (received, reviewing, shortlisted, rejected, hired, withdrawn).
7. Candidate application history and withdrawal.
8. Report listing/candidate abuse and Admin moderation/audit.
9. Expiry and retention policy for listings and applications.
10. Basic aggregate metrics without exposing applicant personal data.

## 4. Explicit non-goals for MVP

- Payroll, employment contracts, e-signatures or legal hiring guarantees.
- Recruitment agency services.
- Paid job promotion, payments or escrow.
- Public exposure of candidate phone/email/CV by default.
- AI screening or automated candidate ranking.
- File uploads until the media/security/retention lifecycle is approved.

## 5. Architecture proposal

- New backend module: `apps/backend/src/modules/jobs`.
- Public API exported from the module `index.ts`; composition root registers routes.
- Tables owned only by Jobs, e.g. `job_listings`, `job_applications`, `job_application_status_history`, `job_reports`.
- Migrations are additive, reversible where practical, and tested against isolated local/staging databases.
- Jobs must not read/write Accounts, Artisans, Advertising or Admin-owned tables directly; use their public APIs.
- Authorization matrix and audit requirements must be approved before implementation.
- Search starts with D1 indexes and bounded filters; no paid search service in MVP.
- Candidate attachments remain disabled until the media lifecycle is operational.

## 6. Privacy and abuse controls

- Data minimization and explicit purpose notice before application submission.
- Candidate contact details visible only to the relevant employer and authorized moderation roles.
- Retention period for rejected/withdrawn applications defined with counsel.
- Rate limits, duplicate-application handling, spam controls and report workflow.
- Employers must not scrape or export the candidate directory.
- Admin access and status changes are audited.

## 7. Acceptance criteria

- Employer cannot publish until verified and authorized.
- Candidate cannot apply to a closed/expired listing.
- Candidate can view and withdraw own application only.
- Employer can see applications only for own listings.
- Cross-employer access returns 404/403 without data leakage.
- Listing status changes are transactional and audited.
- Expired listings are not returned as active.
- Admin moderation is permission-gated and audited.
- UAT includes employer, candidate and moderator mobile journeys.

## 8. Decision gate

Do not implement Jobs before:
1. The core marketplace and authentication UAT are accepted.
2. The owner approves MVP scope and whether employers are a separate role or a verified artisan/workshop capability.
3. The privacy/retention rules are approved.
4. Media attachments are either explicitly excluded or covered by the approved media lifecycle.
5. The module design passes architecture review.

**Recommendation:** keep Jobs & Recruitment optional and out of the immediate production release; it adds a second marketplace domain and expands privacy, moderation and abuse requirements.
