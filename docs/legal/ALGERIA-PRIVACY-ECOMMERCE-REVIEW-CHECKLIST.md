# Algeria privacy and e-commerce legal review pack

**Status:** Internal preparation only — not a legal opinion, compliance certificate, or substitute for a qualified Algerian lawyer and the ANPDP.  
**Prepared:** 2026-12-29  
**Product scope:** Amal marketplace, customer/artisan accounts, public profiles and media, messaging, requests/quotes, organization workspaces, admin moderation, advertising, Firebase/social authentication, Cloudflare hosting/storage, and artisan subscription billing.

## 1. Controlling source set to review

1. **Law 18-07 of 10 June 2018**, personal-data protection, as amended by **Law 25-11 of 24 July 2025**, Official Journal No. 48 (2025): [official Arabic PDF](https://www.douane.gov.dz/IMG/pdf/loi_18-07_du_24_07_2025_ar_dz.pdf); [Ministry of Justice legal portal entry](https://droit.mjustice.gov.dz/content/%D8%AD%D9%85%D8%A7%D9%8A%D8%A9-%D8%A7%D9%84%D8%A3%D8%B4%D8%AE%D8%A7%D8%B5-%D8%A7%D9%84%D8%B7%D8%A8%D9%8A%D8%B9%D9%8A%D9%8A%D9%86-%D9%81%D9%8A-%D9%85%D8%AC%D8%A7%D9%84-%D9%85%D8%B9%D8%A7%D9%84%D8%AC%D8%A9-%D8%A7%D9%84%D9%85%D8%B9%D8%B7%D9%8A%D8%A7%D8%AA-%D8%B0%D8%A7%D8%AA-%D8%A7%D9%84%D8%B7%D8%A7%D8%A8%D8%B9-%D8%A7%D9%84%D8%B4%D8%AE%D8%B5%D9%8A).
2. **Law 18-05 of 10 May 2018**, electronic commerce, Official Journal No. 28: [official journal text hosted by ARPCE](https://www.arpce.dz/fr/file/l7w4c3).
3. **ANPDP** official portal and rights information: [ANPDP](https://anpdp.dz/) and [data-subject notice](https://plaintes.anpdp.dz/notice_ar.php).

The reviewer must confirm the currently effective consolidated text, implementing regulations, authority forms, and applicability to Amal's exact business model.

## 2. Personal-data controller / processor assessment

Determine and document, per activity, whether Amal is a controller, joint controller, processor, or independent controller. Do not assume that the marketplace platform and each artisan have identical roles.

Activities to map:
- Account registration, authentication, recovery, verification and session management.
- Artisan directory/profile, location/commune, availability, portfolio photos and Reels.
- Customer requests, addresses, quotes, work orders, reviews and complaints.
- Messaging, conversation hiding, notifications and moderation.
- Advertising measurement, targeting and campaign reporting.
- Organization workspaces, membership and audit events.
- Subscription billing and Paddle webhook records.
- Support, fraud/security monitoring, backups and analytics.

## 3. Law 25-11 additions to validate and operationalize

The 2025 amendment adds, among other things:

- **Personal-data protection delegate (Articles 41 bis and 41 bis 1):** determine the applicable controller obligations, appoint a qualified delegate where required, document the contact channel and notify the authority as prescribed.
- **Processing-activity registers (Article 41 bis 2):** prepare the controller and processor registers, including contact details, purposes and legal bases, recipient categories (including foreign recipients), data-subject/data categories, retention periods where possible, and a general description of technical/organizational security measures.
- **Processing-operation logs (Article 41 bis 3):** determine the required operational logging for collection, recording, storage, alteration, retrieval, consultation, use, disclosure, interconnection, blocking, encryption, erasure and destruction; preserve operation timestamps and operator/recipient identity where possible.

These items need a legal applicability assessment and a practical mapping to Amal's current audit, access, security and retention systems. The existing organization audit hash chain is not, by itself, proof that every personal-data operation across the platform is logged.

**Scope caution:** Law 25-11 also inserts a separate chapter for processing by competent authorities for criminal-justice purposes. Its provisions on DPIAs, five-day breach notification and related transfers in Articles 45 bis 6–14 must not be automatically treated as universal deadlines/rules for an ordinary private marketplace. Counsel must determine the applicable general-law provisions and any sector-specific obligations. The original Law 18-07 contains separate general provisions that must be read in the consolidated text.

## 4. International data transfers and vendor map

Law 18-07 Articles 44–45 contain rules on transfers of personal data to foreign states, including an authority-authorization/adequate-protection framework and specified derogations. Counsel must determine the legal basis and required ANPDP process for each actual data flow; a vendor's statement that a region is "EU" is not a legal transfer assessment.

Prepare a verified vendor/subprocessor register with:
- Contracting legal entity and role (controller/processor/subprocessor).
- Actual data categories and purposes.
- Processing and backup locations, remote support access and onward transfers.
- Applicable transfer authorization/exception and evidence.
- Retention/deletion, breach notice, security commitments and subprocessor changes.

Initial systems to assess (confirm actual configured regions and data flows; this list is not proof of a transfer):
- Cloudflare Workers, D1, Pages, observability and any future R2 storage.
- Firebase Authentication / Google identity services.
- Meta/Facebook login if activated.
- Paddle for artisan subscription billing and webhook data.
- GitHub Actions/repository and build logs.
- Email/SMS providers, once selected and enabled.

Do not activate a new storage, analytics, messaging or identity provider until the transfer, processor-contract and security review is recorded. R2 remains unenabled.

## 5. Law 18-05 e-commerce review

Counsel must determine which party is the e-provider for each Amal journey: Amal itself (including paid artisan subscriptions), the artisan supplying a service, or both in different transactions.

Review at minimum:
- **Articles 8–9:** registration requirements (commercial register or artisan register, as applicable), hosting/domain requirements, authentication tools and e-provider file obligations. Assess the platform's role separately from each artisan's role.
- **Articles 10–13:** electronic offer and contract requirements; visible and understandable provider identity/contact details; relevant tax and professional registration identifiers; service characteristics and tax-inclusive pricing; availability; delivery/fulfilment; privacy terms; warranty/after-sales; price calculation; payment, cancellation, withdrawal, complaint and return conditions; and explicit review/confirmation of the order before contract formation.
- **Articles 14–18 and remaining applicable provisions:** remedies, performance, receipt/confirmation, supplier responsibility and consumer protections.
- Advertising and sponsored ranking disclosures, complaint handling, artisan verification and dispute allocation.
- Distinguish **Paddle artisan subscription payments** from customer-to-artisan service payments. Amal's current product decision is that Paddle is for artisan plans only; do not imply it processes customer service payments.

## 6. Product evidence to prepare for counsel

- Current privacy notice, terms of use, subscription terms and complaint policy.
- Screenshots and API flows for registration, consent/notice, profile visibility, location, media, messaging, account closure and rights requests.
- Complete data inventory with table, route, queue, cache, media, backup, export and retention mapping.
- Processor/subprocessor register and actual hosting/backup region evidence.
- Data retention schedule and deletion/backup expiry behavior.
- Access-control matrix, audit coverage and incident-response runbook.
- Security test report, restore evidence and remediation log.
- Artisan onboarding/verification fields and consumer-facing offer details.
- Advertising/sponsored content policy and moderation/report handling.
- Paddle contract, billing flows, tax/accounting treatment and webhook records.

## 7. Questions requiring written legal answers

1. Is Amal itself an e-provider under Law 18-05 for its marketplace, directory/discovery, advertising and artisan subscriptions? Which obligations fall on each artisan?
2. What registration, artisan-card, commercial-register, tax-identification, domain and hosting requirements apply to Amal and to artisans at launch?
3. Does the current Pages/Workers/D1/Firebase/Google/Meta/Paddle/GitHub topology involve transfers under Articles 44–45 of Law 18-07? What ANPDP authorization, exception, notice or contractual measures are required?
4. Which Law 25-11 DPO, processing-register and operation-log requirements apply to Amal's legal form, scale and actual processing?
5. Which data-subject rights, notices, retention limits, security, incident-notification and DPIA rules apply to this private marketplace under the consolidated law?
6. What legal basis, notices and restrictions apply to artisan location, public profiles, customer addresses, messages, photos/Reels, analytics, advertising and moderation?
7. What terms, price/tax disclosures, withdrawal/cancellation/refund, complaint and service-delivery evidence are required for the subscription and marketplace journeys?
8. What obligations arise from minors accessing public Reels/profiles, and what age-related safeguards are required?
9. What contracts and allocation of liability are required between Amal, artisans, processors and payment/identity vendors?
10. What evidence and remediation are required before a lawful public launch?

## 8. Closure evidence

This review pack is **preparatory only**. The gate remains blocked until:
- A qualified Algerian lawyer reviews the current consolidated laws and Amal's operating model.
- Written findings, required filings/authorizations and contract changes are recorded.
- Every material finding is assigned, implemented and independently checked.
- The reviewer provides a dated written opinion or sign-off scoped to the actual release.

No statement in this document asserts legal compliance or replaces independent counsel.
