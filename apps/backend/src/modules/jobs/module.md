# Jobs & Recruitment module

## Responsibility
Owns local job listings and candidate applications. It is separate from service requests/quotes and commercial advertising.

## Publication permissions
- Active artisans with an approved professional profile.
- Organizations through active owner, admin, or manager members.
- Platform admin and super-admin.
- Ordinary customers cannot publish.
- Customer and artisan accounts may apply.
- All authorization is server-side; publisher identity is never accepted from client input.

## Listing lifecycle
- Fields: title, description, occupation, mandatory requirements, wilaya, optional commune, work arrangement.
- No salary, wage, budget, compensation, or payment fields.
- Publication date is server-assigned; expiry is exactly seven days later.
- Expired listings disappear from reads immediately and are physically deleted by existing five-minute scheduled maintenance. Applications cascade-delete.
- Publishers may manage their own listings; admins moderate all listings.

## Applications
- One short application note per candidate and listing.
- Candidates can view and withdraw their own applications.
- Listing creator and platform admins can view applications.
- No CV or file attachments in this simplified scope.

## Ownership and API
- Jobs owns job_listings and job_applications.
- Cross-module checks use public APIs for Accounts, Artisans and Organizations.
- Public exports: registerJobsRoutes, runJobsMaintenance.
- Search uses bounded D1 filters and indexes; no paid search service.
