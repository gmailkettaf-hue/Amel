# qqqqe — Historical Amal branch consolidation archive

> **Historical snapshot only.** This file records the 51 branch names from the earlier consolidation. It is not the current branch inventory and is not a source-code backup. The live repository state was rechecked on 29 December 2026: `main` is the only permanent branch; temporary PR branches are tracked separately in GitHub.

## Purpose
This file preserves historical branch names and reachable commit-history references from the earlier cleanup. Do not use its branch inventory as a current GitHub state.

## Important recovery limitation
All 51 non-main branch refs were previously moved to the same commit as main. Therefore their former tip commits and branch-specific file snapshots are not represented by the current branch refs. This file does NOT claim to contain the original full source contents of those branches. It preserves the branch names and the commit-history records returned by GitHub search, which may help identify recoverable work. Do not treat it as a full source-code backup.

## Historical branch names (51; snapshot before removal; not current)
1. `automation/pnpm-lockfile`
2. `chore/cleanup-load-test-comment`
3. `chore/redeploy-core-single-entry`
4. `chore/remove-brain-mcp-v1`
5. `deploy/customer-artisan-production`
6. `dev`
7. `docs/account-continuity-capability-upgrade`
8. `docs/ai-handoff`
9. `docs/constitution-v6.13-pwa-silent-updates`
10. `docs/final-platform-reels-ads`
11. `docs/reconcile-auth-product-decision`
12. `docs/release-readiness-current-state`
13. `export/amal-full-source-artifact`
14. `export/amal-source-only`
15. `feat/advertising-app-foundation`
16. `feat/advertising-backend-module`
17. `feat/advertising-deploy-and-live-ui`
18. `feat/amal-brain-foundation-v1`
19. `feat/approved-customer-artisan-experiences`
20. `feat/core-approved-reception-ui`
21. `feat/core-interface-foundation`
22. `feat/core-interface-v1`
23. `feat/core-modern-discovery`
24. `feat/core-pwa-install-button`
25. `feat/email-or-phone-login`
26. `feat/reels-foundation-v6.6`
27. `feat/reels-public-discovery`
28. `feat/single-core-frontend-deploy`
29. `feature/artisan-profile-approval`
30. `feature/artisan-showcase-seed`
31. `feature/mona-spec-integration`
32. `feature/social-platform-batch-2026-12`
33. `feature/support-center-ui`
34. `fix/amal-release-workflow-guards`
35. `fix/core-page-scroll`
36. `fix/core-reels-production-link`
37. `fix/d1-backup-target-verification`
38. `fix/nullable-social-phone-production`
39. `fix/social-auth-consistency`
40. `fix/social-auth-legacy-owner-audit`
41. `fix/social-auth-safe-migration-owner-link`
42. `integration/reels-core-v1`
43. `ops/d1-backup-automation`
44. `ops/deployment-health-smoke-checks`
45. `ops/staging-restore-drill`
46. `staging`
47. `test/dom-coverage-verified`
48. `test/frontend-100-percent-coverage`
49. `test/frontend-dom-coverage`
50. `test/frontend-entrypoint-coverage`
51. `test/frontend-journey-coverage`

## Historical reachable commit history returned by GitHub (up to 100 records)
1. `d3d8cd1d0e6044c0006440fcf7c30cc583188452` — fix(customer): scroll to artisan profile after opening — https://github.com/gmailkettaf-hue/Amel/commit/d3d8cd1d0e6044c0006440fcf7c30cc583188452
2. `c2a60563b243168dedba47eed813ddb5bf1574df` — docs(handoff): record direct chat reopen and block handling — https://github.com/gmailkettaf-hue/Amel/commit/c2a60563b243168dedba47eed813ddb5bf1574df
3. `b0b78df1fb327c01d237d57a918a9cebe442e94e` — fix(messaging): preserve hidden state for blocked pairs — https://github.com/gmailkettaf-hue/Amel/commit/b0b78df1fb327c01d237d57a918a9cebe442e94e
4. `5c2fd69f52686329befbcae3e10f6da0eaedefcd` — fix(messaging): restore hidden direct thread when reopened — https://github.com/gmailkettaf-hue/Amel/commit/5c2fd69f52686329befbcae3e10f6da0eaedefcd
5. `09eac23a99f3b518b4d8f694bf7fee3efd678322` — style(messaging): keep module imports grouped — https://github.com/gmailkettaf-hue/Amel/commit/09eac23a99f3b518b4d8f694bf7fee3efd678322
6. `3227bc86222069bd2971f372e49314091e5f29c2` — docs(handoff): record customer direct messaging repair — https://github.com/gmailkettaf-hue/Amel/commit/3227bc86222069bd2971f372e49314091e5f29c2
7. `bf3069dc33a295893c6434e356f661a0fe8ed5b3` — docs(state): record artisan profile and direct messaging repair — https://github.com/gmailkettaf-hue/Amel/commit/bf3069dc33a295893c6434e356f661a0fe8ed5b3
8. `b00bde13b77de7e956522d42773a99c297cd9a29` — ui(customer): make artisan profile action explicit — https://github.com/gmailkettaf-hue/Amel/commit/b00bde13b77de7e956522d42773a99c297cd9a29
9. `d613a6fbfd905f8124842c9e8d4ec1e9513b4244` — docs(progress): record direct artisan messaging implementation — https://github.com/gmailkettaf-hue/Amel/commit/d613a6fbfd905f8124842c9e8d4ec1e9513b4244
10. `9c287cb0446194da5ebf224746ff54d6d58e50a2` — docs(messaging): document direct conversation contract — https://github.com/gmailkettaf-hue/Amel/commit/9c287cb0446194da5ebf224746ff54d6d58e50a2
11. `69b1b596b2c78f914008303beea1a7fc3df33439` — fix(messaging): respect blocks when opening direct threads — https://github.com/gmailkettaf-hue/Amel/commit/69b1b596b2c78f914008303beea1a7fc3df33439
12. `65c0b96224d72683f1a83d7aa4fd0671a4d89bbc` — fix(artisan): render request-independent conversations safely — https://github.com/gmailkettaf-hue/Amel/commit/65c0b96224d72683f1a83d7aa4fd0671a4d89bbc
13. `a413890878c0f50a3a3b78ed72d4bbc3c827f4c5` — feat(customer): open artisan profiles and start direct chats — https://github.com/gmailkettaf-hue/Amel/commit/a413890878c0f50a3a3b78ed72d4bbc3c827f4c5
14. `641560bcf509b4e3fe70aa85ee2ab69c04a05f66` — fix(artisans): avoid collision with artisan self-profile route — https://github.com/gmailkettaf-hue/Amel/commit/641560bcf509b4e3fe70aa85ee2ab69c04a05f66
15. `785afd17c3948cc2392a17d3b512a94c9cd472ba` — feat(artisans): expose approved public artisan profiles — https://github.com/gmailkettaf-hue/Amel/commit/785afd17c3948cc2392a17d3b512a94c9cd472ba
16. `542e377762efa40563f2db797de75d079394b105` — feat(messaging): add unique direct conversation pairs — https://github.com/gmailkettaf-hue/Amel/commit/542e377762efa40563f2db797de75d079394b105
17. `1a60e74909a2db6086bdcb3e7cd42d6f8586103d` — feat(messaging): support direct customer-to-artisan conversations — https://github.com/gmailkettaf-hue/Amel/commit/1a60e74909a2db6086bdcb3e7cd42d6f8586103d
18. `129c076a8d76f581eae821d8c6400f6f5fa829c1` — Add one internal artisan showcase profile (#50) — https://github.com/gmailkettaf-hue/Amel/commit/129c076a8d76f581eae821d8c6400f6f5fa829c1
19. `c238481e9a31d7b03faf73ff91a68dcb4b9bb464` — feat: add artisan profile approval workflow — https://github.com/gmailkettaf-hue/Amel/commit/c238481e9a31d7b03faf73ff91a68dcb4b9bb464
20. `4d5b719723bd265025e039160d4087e04fa8209b` — feat: add private support center across apps — https://github.com/gmailkettaf-hue/Amel/commit/4d5b719723bd265025e039160d4087e04fa8209b
21. `463b8be89c5093707945ae6ec39eaeb58f4b0247` — feat: add favorites messaging visibility and private support — https://github.com/gmailkettaf-hue/Amel/commit/463b8be89c5093707945ae6ec39eaeb58f4b0247
22. `9f91674c7b8a5753e1e292e6970d70115ed98442` — docs(auth): reconcile Mona requirements with approved social login — https://github.com/gmailkettaf-hue/Amel/commit/9f91674c7b8a5753e1e292e6970d70115ed98442
23. `993be96b1d86bce97612a5ea1c2ec81820cc3292` — test(frontend): expand Reels and Advertising journeys — https://github.com/gmailkettaf-hue/Amel/commit/993be96b1d86bce97612a5ea1c2ec81820cc3292
24. `297dfe54a2f7006fe9be94eaacdd039f0b9b23c9` — fix(ci): harden Amal production release workflows — https://github.com/gmailkettaf-hue/Amel/commit/297dfe54a2f7006fe9be94eaacdd039f0b9b23c9
25. `f68c2e5fedef3c11d84c12ea06610938ae95d55c` — fix(auth): make phone optional for production social sign-in (#43) — https://github.com/gmailkettaf-hue/Amel/commit/f68c2e5fedef3c11d84c12ea06610938ae95d55c
26. `73c5a655a4a2d643486ad6029ae6f172c4fb81d0` — fix(auth): support legacy owner bootstrap audit records (#42) — https://github.com/gmailkettaf-hue/Amel/commit/73c5a655a4a2d643486ad6029ae6f172c4fb81d0
27. `a1c283f27e06870db088bcc7c430795709aac50d` — fix(deploy): provide public OAuth IDs during Pages builds — https://github.com/gmailkettaf-hue/Amel/commit/a1c283f27e06870db088bcc7c430795709aac50d
28. `9f6603c5662c50cee999df10fd698263a5da91f6` — docs(auth): mark follow-up implementation merged — https://github.com/gmailkettaf-hue/Amel/commit/9f6603c5662c50cee999df10fd698263a5da91f6
29. `6579ba1cf85de347c376bed686cb84ca8966a02a` — fix(auth): make social sign-in migration safe — https://github.com/gmailkettaf-hue/Amel/commit/6579ba1cf85de347c376bed686cb84ca8966a02a
30. `4fd79b144ac42b6901c20fc6965f6d4fac261315` — docs(auth): record owner bootstrap collision blocker — https://github.com/gmailkettaf-hue/Amel/commit/4fd79b144ac42b6901c20fc6965f6d4fac261315
31. `56fe837ca4038666189d57bdf7caca6e08662cf5` — docs(auth): document existing account migration and login blockers — https://github.com/gmailkettaf-hue/Amel/commit/56fe837ca4038666189d57bdf7caca6e08662cf5
32. `563f7d575817f48d2a6a59843ea1e22a77c77c67` — docs(auth): record staging and destructive migration audit — https://github.com/gmailkettaf-hue/Amel/commit/563f7d575817f48d2a6a59843ea1e22a77c77c67
33. `9ff47fb28e9407d1655bc8fbde335730d898e195` — docs: record production social auth readiness audit — https://github.com/gmailkettaf-hue/Amel/commit/9ff47fb28e9407d1655bc8fbde335730d898e195
34. `8690fbf7d350c29d2871748ffed7d48ffa4c2525` — docs: record social auth merge and CI status — https://github.com/gmailkettaf-hue/Amel/commit/8690fbf7d350c29d2871748ffed7d48ffa4c2525
35. `3739b3beb3860e0c2cdfe0a9b67c71eac12f1ce9` — Implement and harden Google/Facebook authentication across Amal (#40) — https://github.com/gmailkettaf-hue/Amel/commit/3739b3beb3860e0c2cdfe0a9b67c71eac12f1ce9
36. `4c98887bd59ace5a915ee1afc9fcbec1532ce6c0` — docs(auth): record owner bootstrap configuration requirement — https://github.com/gmailkettaf-hue/Amel/commit/4c98887bd59ace5a915ee1afc9fcbec1532ce6c0
37. `138a269d22fb825325c9d0b379cf0b99765f1167` — docs(auth): align ADR with prelaunch social auth implementation — https://github.com/gmailkettaf-hue/Amel/commit/138a269d22fb825325c9d0b379cf0b99765f1167
38. `39d37d3925cd43853517973ee0d011d4a4be0789` — fix(auth): promote only the configured verified Google owner — https://github.com/gmailkettaf-hue/Amel/commit/39d37d3925cd43853517973ee0d011d4a4be0789
39. `8554e17571766a4d4ba1ca7f7a57fce70c52c419` — fix(auth): require configured owner email for social bootstrap — https://github.com/gmailkettaf-hue/Amel/commit/8554e17571766a4d4ba1ca7f7a57fce70c52c419
40. `b76dc0b2934dbf85fe88a1c80eaab9fa449b112c` — chore(auth): configure owner bootstrap email binding — https://github.com/gmailkettaf-hue/Amel/commit/b76dc0b2934dbf85fe88a1c80eaab9fa449b112c
41. `775228945cfc6f756c9ccf0689f1c57f44b39931` — refactor(auth): use static accounts repository import — https://github.com/gmailkettaf-hue/Amel/commit/775228945cfc6f756c9ccf0689f1c57f44b39931
42. `9abbb4e59c55978f4e3ff0720a02311706a6ad17` — fix(auth): bootstrap verified Google owner identity — https://github.com/gmailkettaf-hue/Amel/commit/9abbb4e59c55978f4e3ff0720a02311706a6ad17
43. `d7dff075bc74322453f0a8ca5d31d5d2eee49331` — fix(admin): allow social accounts in admin lifecycle operations — https://github.com/gmailkettaf-hue/Amel/commit/d7dff075bc74322453f0a8ca5d31d5d2eee49331
44. `dd948b1d52b33d99e48a5ee74539c377fa5ae546` — fix(auth): support social owner bootstrap and role management — https://github.com/gmailkettaf-hue/Amel/commit/dd948b1d52b33d99e48a5ee74539c377fa5ae546
45. `b656aa0c57c6e6f1b88390682e152f5ab5f0c3cc` — docs(auth): track social auth implementation progress and owner account state — https://github.com/gmailkettaf-hue/Amel/commit/b656aa0c57c6e6f1b88390682e152f5ab5f0c3cc
46. `4aa284c111173c3dcee6b1493ffe2b6cb4aeddb2` — fix(auth): return typed errors for social sign-in failures — https://github.com/gmailkettaf-hue/Amel/commit/4aa284c111173c3dcee6b1493ffe2b6cb4aeddb2
47. `2cbf47bc11c8d64358bb76baf6ec6b7c94e9a22a` — feat(auth): add unified social sign-in endpoint — https://github.com/gmailkettaf-hue/Amel/commit/2cbf47bc11c8d64358bb76baf6ec6b7c94e9a22a
48. `c41b1d1e2ad1bd2244c86ee04178af7a963b00b1` — feat(auth): expose social sign-in validation schema — https://github.com/gmailkettaf-hue/Amel/commit/c41b1d1e2ad1bd2244c86ee04178af7a963b00b1
49. `7b6d87a705821d1805d7a25db6100847bee3b510` — feat(auth): define Google and Facebook sign-in input — https://github.com/gmailkettaf-hue/Amel/commit/7b6d87a705821d1805d7a25db6100847bee3b510
50. `2703006b35c1154ba0cbdff8064bc3a917285c1b` — feat(auth): verify Google and Facebook credentials and issue sessions — https://github.com/gmailkettaf-hue/Amel/commit/2703006b35c1154ba0cbdff8064bc3a917285c1b
51. `37e6a44accbfbb5d2f028a491f768276abe4efb3` — chore(auth): declare social provider configuration — https://github.com/gmailkettaf-hue/Amel/commit/37e6a44accbfbb5d2f028a491f768276abe4efb3
52. `3872a0f4df171b94e9f904af288c7d4be5e8dbcb` — feat(auth): add nullable phone and social identity schema — https://github.com/gmailkettaf-hue/Amel/commit/3872a0f4df171b94e9f904af288c7d4be5e8dbcb
53. `e40c0920d3cc58f09dbc3f033c904f12634d6410` — docs(auth): record Google and Facebook auth decision — https://github.com/gmailkettaf-hue/Amel/commit/e40c0920d3cc58f09dbc3f033c904f12634d6410
54. `af3de7e48bf7bef957e922d8c88f078a5dfa8290` — docs(auth): add Google and Facebook production roadmap — https://github.com/gmailkettaf-hue/Amel/commit/af3de7e48bf7bef957e922d8c88f078a5dfa8290
55. `13f0ee4e35ff7f2419ab9782df2301df58f08262` — chore(auth): sync production Google OAuth client ID in Wrangler — https://github.com/gmailkettaf-hue/Amel/commit/13f0ee4e35ff7f2419ab9782df2301df58f08262
56. `f23e182a4b655c6191ed3edc6a56ea64138d08ba` — fix(pages): disable caching for public legal documents — https://github.com/gmailkettaf-hue/Amel/commit/f23e182a4b655c6191ed3edc6a56ea64138d08ba
57. `a34823d063332b854750d5cb808162d3f6af377b` — fix(pwa): bypass app shell for legal documents — https://github.com/gmailkettaf-hue/Amel/commit/a34823d063332b854750d5cb808162d3f6af377b
58. `f291b947d6b8a4b60d89c6175403c020fde4cc16` — fix(deploy): verify all public legal pages — https://github.com/gmailkettaf-hue/Amel/commit/f291b947d6b8a4b60d89c6175403c020fde4cc16
59. `4c46674dbc028cfec1704c4e8b5d9090c99570a3` — Style Amal public support contact details — https://github.com/gmailkettaf-hue/Amel/commit/4c46674dbc028cfec1704c4e8b5d9090c99570a3
60. `8f26ddf39c43787664f55bfbd2cee9a15a6d3c18` — Add Amal email phone and WhatsApp support contacts — https://github.com/gmailkettaf-hue/Amel/commit/8f26ddf39c43787664f55bfbd2cee9a15a6d3c18
61. `ad06b2d8b4a08eccb226c4a92e1d4203fec361d2` — Add Amal email phone and WhatsApp support contacts — https://github.com/gmailkettaf-hue/Amel/commit/ad06b2d8b4a08eccb226c4a92e1d4203fec361d2
62. `d7ffa9e3eed72bd1099aff3d64171bc26e5d9521` — Add Amal email phone and WhatsApp support contacts — https://github.com/gmailkettaf-hue/Amel/commit/d7ffa9e3eed72bd1099aff3d64171bc26e5d9521
63. `74a5065b7c9d0eb45bb99124400ed26db7111dce` — Add Amal email phone and WhatsApp support contacts — https://github.com/gmailkettaf-hue/Amel/commit/74a5065b7c9d0eb45bb99124400ed26db7111dce
64. `75671a9a5fd2cb431dc7b640e0dc63f6aa0f6b77` — Style public legal links in Amal Core footer — https://github.com/gmailkettaf-hue/Amel/commit/75671a9a5fd2cb431dc7b640e0dc63f6aa0f6b77
65. `7d48322bd3299d995042dc3adbd48851f48335f5` — Link public pricing and legal pages from Amal Core — https://github.com/gmailkettaf-hue/Amel/commit/7d48322bd3299d995042dc3adbd48851f48335f5
66. `27cf56986486270837d9980d8c501af97ef76ddd` — Add public Paddle pricing and legal pages — https://github.com/gmailkettaf-hue/Amel/commit/27cf56986486270837d9980d8c501af97ef76ddd
67. `13dc709cbe6f3751d02307b3ffb4c49ab207ec7b` — Add public Paddle pricing and legal pages — https://github.com/gmailkettaf-hue/Amel/commit/13dc709cbe6f3751d02307b3ffb4c49ab207ec7b
68. `4c83109647bcc4ab131e8a442d4510ccf1a2d3f2` — Add public Paddle pricing and legal pages — https://github.com/gmailkettaf-hue/Amel/commit/4c83109647bcc4ab131e8a442d4510ccf1a2d3f2
69. `ea15a3d96df6da410e94d275dde4a7e7144e15d3` — Add public Paddle pricing and legal pages — https://github.com/gmailkettaf-hue/Amel/commit/ea15a3d96df6da410e94d275dde4a7e7144e15d3
70. `aac4dbed00a0e5c455832ec3b0fae8761b636bdb` — Add public Paddle pricing and legal pages — https://github.com/gmailkettaf-hue/Amel/commit/aac4dbed00a0e5c455832ec3b0fae8761b636bdb
71. `bcbab5df110d1636945942904a7f54c8cd1c26a2` — Assert Paddle lifecycle status mapping in route tests — https://github.com/gmailkettaf-hue/Amel/commit/bcbab5df110d1636945942904a7f54c8cd1c26a2
72. `d8b1d2fc2b140477f24b3633c6c30fed1fb802a3` — Add Paddle webhook and checkout route tests — https://github.com/gmailkettaf-hue/Amel/commit/d8b1d2fc2b140477f24b3633c6c30fed1fb802a3
73. `c42978b6e73aaf1da4d2ba5835f92f09743ad3ed` — Use Accounts public API for Paddle subscription ownership — https://github.com/gmailkettaf-hue/Amel/commit/c42978b6e73aaf1da4d2ba5835f92f09743ad3ed
74. `c2dc5b5886a06db0b62e4f9b31a28a36f9c3f5a4` — Narrow Paddle subscription ID after webhook validation — https://github.com/gmailkettaf-hue/Amel/commit/c2dc5b5886a06db0b62e4f9b31a28a36f9c3f5a4
75. `6dc30301292e5bc1015a0bfbac93cf61a9a5f216` — Move Paddle persistence into billing repository — https://github.com/gmailkettaf-hue/Amel/commit/6dc30301292e5bc1015a0bfbac93cf61a9a5f216
76. `8b0093241661fc4d4c4b453d5e0e193b97066f98` — Document Paddle lifecycle and signature tolerance — https://github.com/gmailkettaf-hue/Amel/commit/8b0093241661fc4d4c4b453d5e0e193b97066f98
77. `bfd2de1ca822079664c2365da80da30fe8be17d6` — Document Paddle lifecycle and signature tolerance — https://github.com/gmailkettaf-hue/Amel/commit/bfd2de1ca822079664c2365da80da30fe8be17d6
78. `f53fa82bbe161376e6e65bc04d1e07976e594c7f` — Harden Paddle subscription lifecycle handling — https://github.com/gmailkettaf-hue/Amel/commit/f53fa82bbe161376e6e65bc04d1e07976e594c7f
79. `ee5226144da9eb1d313e46c8ff20de84b3b80f66` — Complete Paddle checkout route and normalize source formatting — https://github.com/gmailkettaf-hue/Amel/commit/ee5226144da9eb1d313e46c8ff20de84b3b80f66
80. `4beb55ac239ceffc756f97c1873ac0140aac76f1` — Register Paddle billing routes — https://github.com/gmailkettaf-hue/Amel/commit/4beb55ac239ceffc756f97c1873ac0140aac76f1
81. `9363db498d61873e39ac0415891d0e5942ad8972` — Fix Paddle environment binding declarations — https://github.com/gmailkettaf-hue/Amel/commit/9363db498d61873e39ac0415891d0e5942ad8972
82. `7f93a493a592ea480d0daa5be3edf8ae94880825` — Track Paddle billing module and activation gates — https://github.com/gmailkettaf-hue/Amel/commit/7f93a493a592ea480d0daa5be3edf8ae94880825
83. `4ea683850b8ef34185607ddddec336f655f33536` — Add Paddle integration runbook — https://github.com/gmailkettaf-hue/Amel/commit/4ea683850b8ef34185607ddddec336f655f33536
84. `e61013661836b4319cbbe8ad01a6b274f6c772b4` — Document Paddle billing module — https://github.com/gmailkettaf-hue/Amel/commit/e61013661836b4319cbbe8ad01a6b274f6c772b4
85. `a54415284c963e00f95b93627d34b8c0f44e81cb` — Add Paddle API key binding type — https://github.com/gmailkettaf-hue/Amel/commit/a54415284c963e00f95b93627d34b8c0f44e81cb
86. `76123e5ca0ba3f271d714bdb91bbded0dba5bf2f` — Add authenticated Paddle artisan checkout creation — https://github.com/gmailkettaf-hue/Amel/commit/76123e5ca0ba3f271d714bdb91bbded0dba5bf2f
87. `87e8271f03fd07d50d2a141b56e28069e839b5dc` — Register Paddle webhook route — https://github.com/gmailkettaf-hue/Amel/commit/87e8271f03fd07d50d2a141b56e28069e839b5dc
88. `499c467b80d4732895714f5ea307b311380dfb86` — Add Paddle webhook secret binding type — https://github.com/gmailkettaf-hue/Amel/commit/499c467b80d4732895714f5ea307b311380dfb86
89. `09a649752d0799061061633db5007b8430d901f9` — Add billing module exports — https://github.com/gmailkettaf-hue/Amel/commit/09a649752d0799061061633db5007b8430d901f9
90. `a79488bb9f16fbfed1f5c7a7db7288e75b0d2a03` — Add verified Paddle subscription webhook handler — https://github.com/gmailkettaf-hue/Amel/commit/a79488bb9f16fbfed1f5c7a7db7288e75b0d2a03
91. `db8abc9c27bbd6130e869b25e3c8ef7352e1f989` — Add Paddle artisan subscription schema — https://github.com/gmailkettaf-hue/Amel/commit/db8abc9c27bbd6130e869b25e3c8ef7352e1f989
92. `3893fa2b38ac7032def1c1da49d55c05fde4c3dd` — ci(deploy): remove obsolete release gate invocation — https://github.com/gmailkettaf-hue/Amel/commit/3893fa2b38ac7032def1c1da49d55c05fde4c3dd
93. `e023bc46dfb43357844f34771595a958cd20cf40` — ci: remove obsolete commercial gate check — https://github.com/gmailkettaf-hue/Amel/commit/e023bc46dfb43357844f34771595a958cd20cf40
94. `7cd1452b430e3ecc5b7d58f1cdcc6b9bdaf40972` — Remove obsolete commercial release gate checker — https://github.com/gmailkettaf-hue/Amel/commit/7cd1452b430e3ecc5b7d58f1cdcc6b9bdaf40972
95. `d6c0d92634ee3c26568c166b8d8dab1d0658f0c1` — Remove obsolete commercial approval gate from unified deploy — https://github.com/gmailkettaf-hue/Amel/commit/d6c0d92634ee3c26568c166b8d8dab1d0658f0c1
96. `f5dd82a21ccc093cc9806e7ba1890b746f4b5573` — Remove blocking commercial release approval document — https://github.com/gmailkettaf-hue/Amel/commit/f5dd82a21ccc093cc9806e7ba1890b746f4b5573
97. `a7a99637f5fddbd9200fc46b09b10e3eabc5c245` — ci(deploy): add unified full and partial production releases — https://github.com/gmailkettaf-hue/Amel/commit/a7a99637f5fddbd9200fc46b09b10e3eabc5c245
98. `d3c2e2d08f8bc8e84bcc7aa257deda0df91727fb` — style(core): apply very light burgundy theme — https://github.com/gmailkettaf-hue/Amel/commit/d3c2e2d08f8bc8e84bcc7aa257deda0df91727fb
99. `08dbe909b594a36fe618c912425a29309127d55e` — fix(deploy): make Core bundle verification content-agnostic — https://github.com/gmailkettaf-hue/Amel/commit/08dbe909b594a36fe618c912425a29309127d55e
100. `7789abc337a518c95a6835d8d0cfcd0e3c07bb08` — fix(deploy): decouple Core Pages deployment from commercial launch gate — https://github.com/gmailkettaf-hue/Amel/commit/7789abc337a518c95a6835d8d0cfcd0e3c07bb08

## Repository reference at the time this archive was assembled (historical; not current)
- Repository: https://github.com/gmailkettaf-hue/Amel
- Main commit at consolidation time: d3d8cd1d0e6044c0006440fcf7c30cc583188452
- No branch was deleted or modified by creating this file.

## Next recovery step
To reconstruct original branch file contents, the former branch-tip SHAs or an external clone/archive are still required. If those SHAs can be found in a local clone, GitHub PR refs, or another backup, their trees can be exported and merged into a fuller archive.