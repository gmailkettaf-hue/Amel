# Algeria — Privacy, Personal Data and E-commerce Review Checklist

**Status:** preparation checklist for qualified Algerian legal counsel; this is not a legal opinion, compliance certificate, or substitute for ANPDP engagement.  
**Scope:** AMAL marketplace and its production operations.

## 1. Legal framework to verify

Counsel should review the current consolidated text and applicability of at least:
- Law No. 18-07 of 10 June 2018 on the protection of natural persons in the processing of personal data, including amendments (the repository's current legal note also references Law No. 25-11).
- Law No. 18-05 on electronic commerce.
- Applicable consumer-protection, advertising, telecommunications, cybersecurity, records-retention, tax and employment rules depending on the final feature set.
- Current ANPDP procedures, declarations/authorizations, cross-border transfer requirements and any sector-specific requirements.

Do not rely on a summary or historical version of a statute. Counsel must confirm current effective text, implementing instruments and required filings.

## 2. Data inventory required

Create and approve a processing register covering:
- Account identity, contact details and authentication-provider identifiers.
- Artisan professional profile, portfolio images, Reels and availability.
- Customer search activity, requests, reviews, comments and reports.
- Approximate or precise location data, if collected.
- Advertising campaign, impression and click data.
- Administrative actions, security logs and audit records.
- Subscription status and Paddle transaction references (not customer-to-artisan service payments).
- Community content and user-generated messages, where implemented.

For each category record purpose, legal basis, data subjects, source, recipients/processors, storage location, retention period, deletion process, access roles and cross-border transfers.

## 3. Required product and organizational controls

- Clear Arabic privacy notice before collection; provide other languages where appropriate.
- Explain purposes, mandatory/optional fields, retention, recipients, user rights and contact channel.
- Document consent where consent is the appropriate legal basis; do not use a blanket consent for unrelated purposes.
- Establish procedures for access, correction, objection, deletion and other applicable rights.
- Minimize collection and avoid requesting sensitive data without a documented need and legal basis.
- Define lawful processing for location, tracking, analytics, advertising and user-generated media.
- Define artisan/customer content moderation, complaints, abuse reporting and appeal paths.
- Establish retention/deletion schedules and verified deletion across D1, R2/Mux if later approved, backups and logs.
- Define processor contracts and security requirements for Cloudflare, Firebase, Paddle, identity providers, email and any media vendor.
- Assess international transfers, data residency and subprocessors before production use.
- Establish incident response, breach assessment, notification/escalation and evidence preservation.
- Restrict administrator access, enforce MFA where available, and audit privileged operations.
- Provide age/eligibility rules and parental/guardian handling if minors may access the service.

## 4. E-commerce and marketplace boundaries

Counsel must assess:
- Required operator identity and public contact information.
- Mandatory pre-contract information and electronic contract/record requirements.
- Consumer complaint, refund and dispute handling duties.
- Advertising transparency and sponsored-content labeling.
- Whether artisan subscriptions create separate invoicing, tax or consumer obligations.
- The legal effect of AMAL's stated boundary that customer-to-artisan service payments occur directly between the parties and are not intermediated by AMAL.
- Whether listing, ranking, review and moderation policies need additional disclosures.
- Any obligations for online marketplace operators or intermediaries under current Algerian law.

## 5. Documents to prepare for counsel

- Current architecture/data-flow diagram.
- D1 schema inventory and data dictionary.
- Subprocessor and hosting inventory, including regions and transfer paths.
- Draft Arabic privacy notice and terms of use.
- Cookie/local-storage and analytics inventory.
- Retention/deletion schedule.
- User-rights request procedure.
- Security incident response runbook.
- Admin permission matrix and audit examples.
- Advertising, moderation, reports and user-generated-content policies.
- Data processing agreements and vendor terms.
- A list of all production and staging domains.

## 6. Approval record

| Item | Status | Evidence / owner |
|---|---|---|
| Processing register | Not yet approved | Product/engineering |
| Privacy notice (Arabic) | Drafting required | Counsel |
| Terms of use | Drafting required | Counsel |
| ANPDP applicability/filing | Counsel to determine | Legal counsel |
| Cross-border transfer assessment | Not approved | Counsel |
| Retention/deletion schedule | Not approved | Product + counsel |
| Incident/breach procedure | Technical draft required | Security + counsel |
| Advertising disclosure | Not approved | Counsel |
| E-commerce disclosures | Not approved | Counsel |
| Final legal sign-off | Not received | Algerian counsel |

**Release gate:** no claim of legal compliance, no assertion that a filing is unnecessary, and no public legal notice should be presented as counsel-approved until the qualified Algerian lawyer confirms it in writing.
