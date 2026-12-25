# Artisans

1. Purpose: manage artisan professional profiles and their service offerings.
2. Owned tables: artisan_profiles, artisan_service_offerings, artisan_profile_review_history.
3. Public API: registerArtisanRoutes; getArtisanProfile; listArtisanOfferings.
4. Commands/queries: read/update own profile; submit or resubmit for review; Admin review queue, approve/reject with reason and review history; create/list/deactivate own offerings.
5. Events: Artisans.ProfileUpdated, Artisans.OfferingCreated, Artisans.OfferingDeactivated.
6. Dependencies: Accounts owns identity; Catalog owns category/item references. No direct cross-module SQL writes.
7. Approval policy: existing profiles remain approved during migration; profiles created after migration start pending and stay hidden from public discovery until Admin approval. Rejections require a reason and artisans may resubmit. Review history is retained in the Artisans-owned table.
8. Tests/DoD: authentication, artisan role and permission guards; input validation; ownership isolation; paired coordinates; price constraints; review state transitions; Outbox statements in same D1 batch; no media fields or R2 dependency.