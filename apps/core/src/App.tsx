import { appEntries } from "./config/apps";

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
          بوابتك الموحدة إلى تطبيقات أمال
        </div>
      </header>

      <section className="home-grid" aria-label="شاشة استقبال أمال">
        <section className="campaign-area" aria-labelledby="campaign-title">
          <div className="campaign-heading">
            <span className="eyebrow">المساحة الإعلانية الرئيسية</span>
            <span className="campaign-label">AMAL DISPLAY</span>
          </div>

          <div className="tv-shell">
            <div className="tv-screen">
              <div className="screen-grid" aria-hidden="true" />
              <div className="screen-content">
                <div className="screen-brand">
                  <span className="screen-brand-mark">أ</span>
                  <span>AMAL <small>DISPLAY</small></span>
                </div>
                <span className="screen-kicker">مساحة الإعلانات الممولة</span>
                <h1 id="campaign-title">كل ما تحتاجه،<br /><em>يبدأ من أمال.</em></h1>
                <p>
                  مساحة مخصصة لعرض الحملات الإعلانية المعتمدة، واكتشاف الخدمات والفرص المحلية.
                </p>
                <div className="screen-status">
                  <span />
                  ستظهر الحملات النشطة هنا
                </div>
              </div>
              <div className="screen-orbit orbit-one" aria-hidden="true" />
              <div className="screen-orbit orbit-two" aria-hidden="true" />
            </div>
            <div className="tv-bezel-bottom">
              <span className="tv-indicator" />
              <span>AMAL CORE</span>
            </div>
            <div className="tv-stand" aria-hidden="true" />
          </div>
          <div className="campaign-caption">
            <span>إعلانات ممولة</span>
            <span className="caption-divider" />
            <span>خدمات محلية</span>
            <span className="caption-divider" />
            <span>فرص حقيقية</span>
          </div>
        </section>

        <aside className="launcher" aria-labelledby="launcher-title">
          <div className="launcher-heading">
            <span className="eyebrow">تطبيقات مستقلة — مدخل واحد</span>
            <h2 id="launcher-title">اختر وجهتك</h2>
            <p>انتقل مباشرة إلى التطبيق الذي تحتاجه. لكل تطبيق واجهته ومسؤوليته المستقلة.</p>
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
                <div className={`app-entry app-entry-disabled tone-${entry.tone}`} aria-disabled="true" key={entry.id}>
                  <span className="app-index">0{index + 1}</span>
                  <span className="app-mark" aria-hidden="true">{entry.mark}</span>
                  <span className="app-copy">
                    <strong>{entry.title}</strong>
                    <small>{entry.description}</small>
                  </span>
                  <span className="app-soon">قريباً</span>
                </div>
              )
            ))}
          </nav>
          <div className="launcher-footer">
            <span className="footer-seal">أ</span>
            <span>أمال تجمعك بالتطبيق المناسب.</span>
          </div>
        </aside>
      </section>

      <section className="platform-overview" aria-labelledby="overview-title">
        <div className="overview-intro">
          <span className="eyebrow">منظومة أمال</span>
          <h2 id="overview-title">منصة واحدة، وتجارب متخصصة.</h2>
          <p>تبدأ رحلتك من Core، ثم تنتقل إلى التطبيق المستقل الذي يقدم الخدمة المطلوبة.</p>
        </div>
        <div className="overview-points">
          <article className="overview-point">
            <span className="overview-number">01</span>
            <strong>اكتشف</strong>
            <p>تعرّف على الخدمات والحرفيين والمحتوى.</p>
          </article>
          <article className="overview-point">
            <span className="overview-number">02</span>
            <strong>انتقل</strong>
            <p>افتح التطبيق المتخصص مباشرة دون دمج واجهاته داخل Core.</p>
          </article>
          <article className="overview-point">
            <span className="overview-number">03</span>
            <strong>استفد</strong>
            <p>تواصل مع الطرف الآخر مباشرة، وتبقى كل وظيفة في تطبيقها.</p>
          </article>
        </div>
      </section>

      <footer className="footer">
        <span>© {new Date().getFullYear()} AMAL</span>
        <span>AMAL CORE — العرض والربط والتنقل.</span>
      </footer>
    </main>
  );
}
