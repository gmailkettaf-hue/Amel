# Jobs & Recruitment — Simplified Product Specification

**Status:** approved simplified scope. Backend module belongs to the existing AMAL backend Modular Monolith.

## Purpose
A local marketplace section for publishing job opportunities and receiving applications. It remains separate from service requests/quotes and commercial advertising.

## Who may publish
- Active artisans with an approved professional profile.
- Organizations through active members with owner, admin, or manager membership.
- Platform admin and super-admin.
- Ordinary customer accounts cannot publish.
- Customers and artisans may apply.

Publisher identity and permissions are verified by the backend; client-supplied publisher type or ID is never trusted.

## Listing fields
- Job title and description.
- Occupation/professional category.
- Mandatory job requirements.
- Wilaya and optional commune.
- Work arrangement: full-time, part-time, temporary, or project.
- Publication date assigned by the server.
- Expiry date assigned by the server to exactly seven days after publication.

Salary, wage, budget, compensation and payment fields are removed. No salary entry or filtering.

## Lifecycle and applications
- Listings are public while active and not expired.
- Publishers may edit or remove their own listings; platform administrators may moderate all listings.
- Candidates can submit one short application note, view their application history and withdraw.
- Listing creator and platform administrators can view applications.
- CV/file attachments are excluded.
- Expired listings disappear from reads immediately and are physically deleted by the existing five-minute scheduled maintenance; applications cascade-delete. No new paid service or standalone Worker.

## Backend architecture
- Module path: apps/backend/src/modules/jobs.
- Jobs owns job_listings and job_applications.
- Separate domain module inside the existing Cloudflare Worker + D1 Modular Monolith, not a separate Worker or database.
- Cross-module checks use public APIs for Accounts, Artisans and Organizations.
- Additive D1 migration, indexed bounded search, server-side authorization and tests are required.

## Out of scope
Salary/compensation, CV uploads, payroll, contracts, e-signatures, recruitment agencies, paid promotion, payments, escrow, AI screening or ranking.
