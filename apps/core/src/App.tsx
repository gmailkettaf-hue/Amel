import { appEntries, adminEntryUrl } from "./config/apps";

export default function App() {
  return (
    <main className="core" dir="rtl">
      <header className="topbar">
        <a className="brand" href="/" aria-label="أمال — الصفحة الرئيسية">
          <span className="brand-mark">أ</span>
          <span className="brand-copy">
            <strong>أمال</strong>
            <small>AMAL CORE</small>
          </span>
        </a>
        <div className="topbar-note">
          <span className="status-dot" />
          بوابتك إلى خدمات أمال
        </div>
        {adminEntryUrl ? (
          <a className="admin-link" href={adminEntryUrl}>
            <span aria-hidden="true">⌘</span>
            دخول الإدارة
          </a>
        ) : (
          <span className="admin-link" aria-disabled="true">
            <span aria-hidden="true">⌘</span>
            الإدارة غير متاحة حالياً
          </span>
        )}
      </header>

      <section className="home-grid" aria-label="بوابة تطبيقات أمال">
        <section className="campaign-area" aria-labelledby="campaign-title">
          <div className="campaign-frame">
            <div className="campaign-topline">
              <span className="eyebrow">المساحة الإعلانية الرئيسية</span>
              <span className="campaign-label">AMAL DISPLAY</span>
            </div>
            <div className="campaign-empty">
              <div className="campaign-symbol" aria-hidden="true">
                <span>أ</span>
                <i />
              </div>
              <span className="campaign-kicker">مساحة العرض المميزة</span>
              <h1 id="campaign-title">كل ما تحتاجه،<br /><em>يبدأ من أمال.</em></h1>
              <p>
                نعرض هنا الحملات الإعلانية المعتمدة. عند توفر حملة نشطة ستظهر في هذه المساحة.
              </p>
              <div className="campaign-foot">
                <span className="campaign-line" />
                <span>خدمات محلية · فرص حقيقية · مجتمع واحد</span>
              </div>
            </div>
            <div className="campaign-corner corner-one" />
            <div className="campaign-corner corner-two" />
          </div>
        </section>

        <aside className="launcher" aria-labelledby="launcher-title">
          <div className="launcher-heading">
            <span className="eyebrow">منصة واحدة، تطبيقات مستقلة</span>
            <h2 id="launcher-title">إلى أين تريد الذهاب؟</h2>
            <p>اختر المساحة المناسبة لك. كل تطبيق يعمل بشكل مستقل.</p>
          </div>
          <nav className="app-list" aria-label="تطبيقات أمال">
            {appEntries.map((entry, index) => (
              entry.href ? (
                <a className={`app-entry tone-${entry.tone}`} href={entry.href} key={entry.id}>
                  <span className="app-index">0{index + 1}</span>
                  <span className="app-mark" aria-hidden="true">{entry.mark}</span>
                  <span className="app-copy">
                    <strong>{entry.title}</strong>
                    <small>{entry.description}</small>
                  </span>
                  <span className="app-arrow" aria-hidden="true">↗</span>
                </a>
              ) : (
                <div className={`app-entry tone-${entry.tone}`} aria-disabled="true" key={entry.id}>
                  <span className="app-index">0{index + 1}</span>
                  <span className="app-mark" aria-hidden="true">{entry.mark}</span>
                  <span className="app-copy">
                    <strong>{entry.title}</strong>
                    <small>{entry.description}</small>
                  </span>
                  <span className="app-arrow" aria-hidden="true">قريباً</span>
                </div>
              )
            ))}
          </nav>
          <div className="launcher-footer">
            <span className="footer-seal">أ</span>
            <span>تجربة أمال تبدأ باختيارك.</span>
          </div>
        </aside>
      </section>

      <footer className="footer">
        <span>© {new Date().getFullYear()} AMAL</span>
        <span>بوابة الربط والتنقل — لا تدير معاملات التطبيقات.</span>
      </footer>
    </main>
  );
}
