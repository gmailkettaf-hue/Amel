# AMAL — Local Services & Artisan Marketplace

**مرحلة المشروع:** أصل تقني قيد الإكمال التشغيلي — ليس إطلاقاً تجارياً معتمداً.  
**السوق الأول:** ولاية سطيف، الجزائر.  
**اللغة الأساسية للمنتج:** العربية (RTL).  
**المستودع:** `gmailkettaf-hue/Amel`.

AMAL is a modular-monolith marketplace for discovering local services and artisans. The first target market is Sétif Province, Algeria. This repository contains the product's frontend applications, backend, shared packages, database migrations, tests, operational workflows and architecture documentation.

> **Truthful status:** source code and infrastructure are present, but source presence, a passing CI run, or a successful Pages deployment does not by itself prove end-to-end production readiness. Check the live evidence and release gates below before making operational or commercial claims.

## Product surfaces

| Application | Responsibility | Production URL |
|---|---|---|
| Core | Entry point, product discovery and navigation | https://amal-core.pages.dev/ |
| Customer | Customer marketplace experience | https://amal-customer.pages.dev/ |
| Artisan | Artisan profile and business workspace | https://amal-artisan.pages.dev/ |
| Admin | Protected administration and moderation | https://amal-admin.pages.dev/ |
| Reels | Short-video discovery and engagement | https://amal-reels.pages.dev/ |
| Advertising | Campaign management and ad operations | https://amal-advertising.pages.dev/ |
| Community | Independent community experience/backend surface | https://amal-community.pages.dev/ |

The frontends are independently built and deployed. They share the product identity and backend contracts; they are not separate businesses or separate repositories. Core is a navigation/presentation surface and must not absorb business logic owned by the applications.

## Architecture

- **Repository:** pnpm workspace monorepo.
- **Frontend:** React 18, Vite, TypeScript strict mode, shared UI packages.
- **Backend:** Cloudflare Workers, Hono, TypeScript, Zod.
- **Database:** Cloudflare D1 with ordered SQL migrations.
- **Testing/tooling:** Vitest, Playwright, ESLint, TypeScript project references, architecture validation and GitHub Actions.
- **Domain style:** Modular Monolith, explicit module ownership and public module APIs. This is not a microservices deployment.
- **Infrastructure:** Cloudflare Pages and Workers. Production and staging data stores are isolated.

See [CONSTITUTION.md](./CONSTITUTION.md), [architecture docs](./docs/architecture/), and [operations docs](./docs/operations/).

## Local development

### Prerequisites

- Node.js version supported by the repository toolchain.
- pnpm 9.15.0 (the pinned package manager).
- Git.
- Cloudflare account and Wrangler only when running backend/Cloudflare workflows that require remote resources.

### Install

```bash
corepack enable
corepack prepare pnpm@9.15.0 --activate
pnpm install --frozen-lockfile
```

### Run applications

```bash
pnpm dev:core
pnpm dev:customer
pnpm dev:artisan
pnpm dev:admin
pnpm dev:reels
pnpm dev:advertising
pnpm dev:community
pnpm dev:backend
```

Run each command in its own terminal. Check the package scripts and each app's README/configuration for required environment variables and ports. Do not copy production secrets into local files or commit them.

### Quality checks

```bash
pnpm typecheck
pnpm lint
pnpm validate:arch
pnpm test
pnpm test:e2e
pnpm build
```

Run the checks from the repository root. A green result applies only to the exact commit and environment where it ran; link the CI run in any release record.

## Environments and deployment

- **Production:** Cloudflare Workers/Pages production resources.
- **Staging:** isolated staging Worker and D1 resources.
- **Load test:** isolated resources; never use production D1 for tests or restore drills.
- Deploy through the approved GitHub Actions workflow and production environment gates. Do not bypass required approvals or run an ad-hoc production deployment to work around a failed workflow.
- Before any production migration, verify the exact migration ledger, backup/restore plan, rollback path, and the target database ID.
- Never expose API keys, tokens, passwords, signing secrets, or private environment values in logs, issues, screenshots, or this repository.

See [deployment and recovery runbook](./docs/operations/deployment-and-recovery-runbook.md) and [release readiness](./docs/release-readiness.md).

## Important release gates

The following are **not to be represented as complete** until evidence is attached:

1. Real registration/login and account recovery journeys with the currently approved identity providers.
2. OTP/SMS delivery: disabled until an Algeria-capable provider is approved, configured and tested.
3. Media: upload, validation, processing/transcoding, moderation, playback, retention and deletion. The legacy Mux route is fail-closed. No storage/video provider is approved or enabled by this README.
4. Jobs & Recruitment: backend domain module in the Modular Monolith; deployment and runtime acceptance are tracked separately.
5. Production observability: logs, traces, actionable alerts and tested incident response.
6. Real-user UAT on supported mobile devices and constrained networks.
7. Privacy/e-commerce legal review and publication of approved notices/terms.
8. Custom domain: currently pages.dev URLs; configure only a domain owned and controlled by the project owner.
9. Verified production/staging parity and latest CI evidence.
10. Confirmed ownership/transferability of source, brand, domains, accounts, data and third-party licenses before any acquisition.

## Product and business boundaries

- The first market is Sétif Province.
- Customer-to-artisan service payments remain directly between the parties; AMAL does not act as escrow or intermediary for those payments.
- Paddle is reserved for artisan subscriptions only where the approved commercial configuration is active.
- No new paid provider, plan, add-on, bucket, domain or video service may be activated without a cost review and explicit approval.
- Account roles and administrative permissions are server-controlled; clients must never grant themselves privileged roles.

## Security and data handling

- Treat all production data as confidential.
- Use least-privilege access for GitHub, Cloudflare and connected services.
- Keep secrets in the platform's secret store, never in source control.
- Use synthetic or minimized data in tests and demos.
- Record administrative decisions and sensitive state changes in the audit trail.
- Do not claim legal compliance based solely on technical controls or draft policy text.

## Documentation map

| Document | Purpose |
|---|---|
| [Constitution](./CONSTITUTION.md) | Product and architecture authority |
| [Decision log](./docs/operations/DECISION_LOG.md) | Accepted and superseded decisions |
| [Project state](./docs/operations/PROJECT_STATE.md) | Evidence-based implementation status |
| [Release readiness](./docs/release-readiness.md) | Launch gates |
| [Deployment runbook](./docs/operations/deployment-and-recovery-runbook.md) | Deployment and recovery |
| [Media lifecycle](./docs/architecture/provider-neutral-media-contract.md) | Provider-neutral media contract and blockers |
| [UAT plan](./docs/quality/UAT-PLAN.md) | User acceptance scenarios and evidence |
| [Demo storyboard](./docs/commercial/DEMO-STORYBOARD.md) | Short product demonstration |
| [Privacy/legal checklist](./docs/legal/ALGERIA-PRIVACY-REVIEW.md) | Legal-review preparation, not legal advice |
| [Jobs & Recruitment brief](./docs/product/JOBS-RECRUITMENT-BRIEF.md) | Optional future domain |
| [Custom domain runbook](./docs/operations/CUSTOM-DOMAIN-RUNBOOK.md) | Domain prerequisites and setup |

## Acquisition / handover

AMAL can be evaluated as a software asset only after a buyer receives an evidence pack: exact source commit, CI reports, architecture map, database/migration inventory, deployment instructions, service and cost inventory, known gaps, security review, IP/brand ownership records, and a list of third-party dependencies and licenses. Do not market the codebase as a live, revenue-generating marketplace without independently verified users, activity and revenue evidence.

---

# AMAL — منصة سوق الخدمات والحرفيين

**حالة المشروع:** أصل تقني قيد الإكمال التشغيلي، وليس منصة معتمدة للإطلاق التجاري حتى الآن.  
**السوق الأول:** ولاية سطيف، الجزائر.  
**لغة المنتج الأساسية:** العربية واتجاه RTL.

أمال منصة لاكتشاف الخدمات المحلية والحرفيين. يحتوي هذا المستودع على واجهات المنصة، والـ Backend، والحزم المشتركة، وترحيلات قاعدة البيانات، والاختبارات، ووثائق التشغيل والقرارات المعمارية.

> وجود الكود أو نجاح CI أو نشر واجهة لا يثبت وحده أن جميع الوظائف تعمل من البداية إلى النهاية في الإنتاج. يجب ربط كل ادعاء بدليل من نفس الإصدار والبيئة.

## التطبيقات

| التطبيق | المسؤولية | رابط الإنتاج |
|---|---|---|
| Core | المدخل الرئيسي والعرض والتنقل | https://amal-core.pages.dev/ |
| Customer | تجربة العميل واكتشاف الخدمات | https://amal-customer.pages.dev/ |
| Artisan | ملف الحرفي وإدارة نشاطه | https://amal-artisan.pages.dev/ |
| Admin | الإدارة والإشراف المحمي | https://amal-admin.pages.dev/ |
| Reels | اكتشاف الفيديوهات والتفاعل | https://amal-reels.pages.dev/ |
| Advertising | إدارة الحملات الإعلانية | https://amal-advertising.pages.dev/ |
| Community | تجربة المجتمع وخدماتها المستقلة | https://amal-community.pages.dev/ |

التطبيقات مستقلة في البناء والنشر ومسؤوليات المجال، لكنها أجزاء من منتج واحد ومستودع واحد. Core للعرض والتنقل ولا يستحوذ على منطق الأعمال الخاص بالتطبيقات.

## البنية التقنية

- مستودع Monorepo باستخدام pnpm workspaces.
- React 18 وVite وTypeScript strict للواجهات.
- Cloudflare Workers وHono وZod للـ Backend.
- Cloudflare D1 لقاعدة البيانات وترحيلات SQL.
- Vitest وPlaywright وESLint وTypeScript وGitHub Actions للاختبار والأتمتة.
- Modular Monolith بحدود وحدات وواجهات عامة واضحة؛ وليس بنية Microservices.

## التشغيل المحلي

المتطلبات: Node.js متوافق مع إعدادات المشروع، وpnpm 9.15.0، وGit.

```bash
corepack enable
corepack prepare pnpm@9.15.0 --activate
pnpm install --frozen-lockfile
```

تشغيل كل تطبيق في نافذة طرفية مستقلة:

```bash
pnpm dev:core
pnpm dev:customer
pnpm dev:artisan
pnpm dev:admin
pnpm dev:reels
pnpm dev:advertising
pnpm dev:community
pnpm dev:backend
```

فحوصات الجودة:

```bash
pnpm typecheck
pnpm lint
pnpm validate:arch
pnpm test
pnpm test:e2e
pnpm build
```

تُعد نتيجة الفحص صالحة فقط للـ commit والبيئة اللذين نُفذت عليهما. يجب إرفاق رابط CI في سجل كل إصدار.

## بوابات الإطلاق

لا يجوز وصف العناصر التالية بأنها مكتملة قبل إرفاق أدلة تشغيل فعلية:

1. اختبار التسجيل والدخول واستعادة الحساب بمزودي الهوية المعتمدين.
2. OTP/SMS: يبقى معطلاً إلى حين اعتماد مزود يدعم الجزائر واختبار الإرسال والاستقبال.
3. الوسائط: الرفع والتحقق والمعالجة والتحويل والمراجعة والتشغيل والاحتفاظ والحذف. مسار Mux القديم مغلق افتراضياً، ولا يوجد مزود وسائط معتمد أو مفعّل في هذه الوثيقة.
4. التوظيف والوظائف: نطاق اختياري مخطط، وليس وحدة Backend منفذة حالياً.
5. المراقبة: Logs وTraces وتنبيهات قابلة للتصرف واختبار الاستجابة للحوادث.
6. اختبار قبول حقيقي على الهواتف والشبكات المحدودة.
7. مراجعة قانونية للخصوصية والتجارة الإلكترونية واعتماد النصوص المنشورة.
8. النطاق المخصص: عناوين pages.dev الحالية فقط إلى حين توفير نطاق مملوك للمشروع.
9. تطابق الإنتاج وStaging مع أدلة CI حديثة.
10. توثيق ملكية ونقل الكود والعلامة والنطاقات والحسابات والبيانات والتراخيص قبل أي استحواذ.

## حدود المنتج والتكاليف

- السوق الأول ولاية سطيف.
- الدفع مقابل الخدمة بين العميل والحرفي مباشر بين الطرفين؛ لا تعمل أمال كوسيط أو ضامن أو حساب ضمان.
- Paddle لا يستخدم إلا لاشتراكات الحرفيين وفق الإعداد التجاري المعتمد.
- لا يتم تفعيل مزود مدفوع أو خطة أو إضافة أو حاوية تخزين أو نطاق أو خدمة فيديو جديدة دون مراجعة التكلفة وموافقة صريحة.
- الأدوار والصلاحيات الإدارية تُفرض من الخادم ولا يمنحها العميل لنفسه.

## الأمن والخصوصية

- بيانات الإنتاج سرية.
- أقل صلاحيات لازمة لحسابات GitHub وCloudflare والخدمات المتصلة.
- الأسرار في مخزن الأسرار فقط، لا في Git.
- بيانات اصطناعية أو أقل قدر ممكن من البيانات في الاختبارات والعروض.
- تسجيل قرارات الإدارة والتغييرات الحساسة في سجل التدقيق.
- لا يثبت الكود وحده الامتثال القانوني.

## خريطة الوثائق

- الدستور: `CONSTITUTION.md`.
- حالة المشروع: `docs/operations/PROJECT_STATE.md`.
- جاهزية الإطلاق: `docs/release-readiness.md`.
- التشغيل والاستعادة: `docs/operations/deployment-and-recovery-runbook.md`.
- عقد الوسائط: `docs/architecture/provider-neutral-media-contract.md`.
- خطة UAT: `docs/quality/UAT-PLAN.md`.
- العرض المصور: `docs/commercial/DEMO-STORYBOARD.md`.
- المراجعة القانونية: `docs/legal/ALGERIA-PRIVACY-REVIEW.md`.
- الوظائف والتوظيف: `docs/product/JOBS-RECRUITMENT-BRIEF.md`.
- النطاق المخصص: `docs/operations/CUSTOM-DOMAIN-RUNBOOK.md`.

## حزمة التسليم أو الاستحواذ

يجب أن يحصل المشتري على commit محدد، وتقارير CI، وخريطة معمارية، وجرد قاعدة البيانات والترحيلات، ودليل النشر، وجرد الخدمات والتكاليف، وقائمة الفجوات، ومراجعة أمنية، وإثباتات ملكية الكود والعلامة، وقائمة التبعيات وتراخيصها. لا يُسوّق المشروع على أنه سوق حي يحقق إيرادات دون بيانات مستخدمين ونشاط وإيرادات موثقة بصورة مستقلة.
