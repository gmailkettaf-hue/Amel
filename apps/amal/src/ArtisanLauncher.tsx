import { useEffect, useMemo, useState } from "react";
import { api, EmailPasswordLogin, SocialAuthButtons, type AmalSession } from "@amal/ui";

type Artisan = {
  user_id: string;
  display_name: string;
  bio: string | null;
  commune: string;
  years_experience: number;
  is_available: number;
  is_showcase: number;
  offering_id: string;
  category_id: string;
  item_id: string | null;
  title: string;
  description: string | null;
  price_min: number | null;
  price_max: number | null;
  price_type: string;
};
type ArtisanProfile = { artisan: Omit<Artisan, "offering_id" | "category_id" | "item_id" | "title" | "description" | "price_min" | "price_max" | "price_type">; offerings: Artisan[] };
const tradeMarks: Array<[RegExp, string]> = [
  [/كهرب|electric/i, "ϟ"], [/سباك|plumb/i, "⌁"], [/نجار|wood|carpent/i, "▤"],
  [/بناء|بناءات|maçon|mason/i, "⌂"], [/خياط|sew/i, "✂"], [/دهان|paint/i, "◒"],
  [/حلاق|hair/i, "✂"], [/طبخ|طباخ|cook/i, "♨"], [/ميكانيك|mechan/i, "⚙"],
];
function tradeMark(value: string): string { return tradeMarks.find(([pattern]) => pattern.test(value))?.[1] ?? "✳"; }

export default function ArtisanLauncher(props: {
  session: AmalSession | null;
  authLoading: boolean;
  authError: string;
  onAuthenticated: (session: AmalSession) => void;
  onNavigate: (path: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [artisans, setArtisans] = useState<Artisan[]>([]);
  const [limit, setLimit] = useState(16);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState<ArtisanProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    const timer = window.setTimeout(() => {
      void api<{ artisans: Artisan[] }>(`/api/v1/artisans?limit=${limit}${query.trim() ? `&q=${encodeURIComponent(query.trim())}` : ""}`)
        .then(result => { if (active) setArtisans(result.artisans ?? []); })
        .catch(error => { if (active) setLoadError(error instanceof Error ? error.message : "تعذر تحميل الحرفيين."); })
        .finally(() => { if (active) setLoading(false); });
    }, query ? 220 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query, limit]);

  const visibleArtisans = useMemo(() => {
    const unique = new Map<string, Artisan>();
    for (const artisan of artisans) if (!unique.has(artisan.user_id)) unique.set(artisan.user_id, artisan);
    return [...unique.values()];
  }, [artisans]);

  async function openProfile(artisan: Artisan) {
    setProfileLoading(true);
    setSelected({ artisan: artisan as ArtisanProfile["artisan"], offerings: [] });
    try {
      const profile = await api<ArtisanProfile>(`/api/v1/artisans/${encodeURIComponent(artisan.user_id)}/profile`);
      setSelected(profile);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "تعذر فتح ملف الحرفي.");
    } finally { setProfileLoading(false); }
  }

  return (
    <main className="launcher" dir="rtl">
      <div className="launcher-atmosphere" aria-hidden="true"><i /><i /><i /></div>
      <header className="launcher-header">
        <a className="launcher-brand" href="/" onClick={event => event.preventDefault()}><span className="launcher-brand-mark">أ</span><span>أمال</span></a>
        <span className="launcher-header-note">حرفيون موثوقون بالقرب منك</span>
        <button className="launcher-login-trigger" type="button" onClick={() => { setAuthMode("login"); setAuthOpen(true); }}>{props.session ? props.session.user.displayName : "دخول"} <span aria-hidden="true">⌁</span></button>
      </header>

      <section className="launcher-hero">
        <p className="launcher-eyebrow">منصة الحرف والخدمات الجزائرية</p>
        <h1>مهارتهم، أقرب <em>إليك.</em></h1>
        <p className="launcher-subtitle">اكتشف حرفيين وخدمات محلية، وتواصل مباشرة لإنجاز عملك.</p>
        <label className="launcher-search"><span aria-hidden="true">⌕</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="ابحث عن حرفي أو مهنة..." aria-label="ابحث عن حرفي أو مهنة" /><kbd>بحث</kbd></label>
      </section>

      <section className="launcher-directory" aria-labelledby="launcher-directory-title">
        <div className="launcher-section-heading"><div><span>اكتشف المهارات</span><h2 id="launcher-directory-title">الحرفيون</h2></div><span className="launcher-live-dot">متاحون للطلب</span></div>
        {props.authError ? <p className="launcher-error" role="alert">{props.authError}</p> : null}
        {loadError ? <p className="launcher-error" role="alert">{loadError}</p> : null}
        {loading && !visibleArtisans.length ? <p className="launcher-loading" role="status">جارٍ اكتشاف الحرفيين…</p> : null}
        {!loading && !visibleArtisans.length && !loadError ? <p className="launcher-empty">لا توجد نتائج مطابقة حالياً.</p> : null}
        <div className="artisan-launcher-grid">
          {visibleArtisans.map(artisan => (
            <button className="artisan-launcher-card" key={artisan.user_id} type="button" onClick={() => void openProfile(artisan)}>
              <span className="artisan-launcher-icon" aria-hidden="true">{tradeMark(artisan.title)}</span>
              <strong>{artisan.display_name}</strong>
              <small>{artisan.title}</small>
              <span className="artisan-launcher-location">{artisan.commune}</span>
            </button>
          ))}
        </div>
        <button className="launcher-load-more" type="button" disabled={loading || visibleArtisans.length < limit} onClick={() => setLimit(value => Math.min(value + 16, 80))}>{loading ? "جارٍ التحميل…" : "عرض المزيد من الحرفيين"}</button>
      </section>

      <nav className="launcher-bottom-nav" aria-label="التنقل الرئيسي">
        <button type="button" className="is-active" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}><span>⌂</span>الرئيسية</button>
        <button type="button" onClick={() => document.getElementById("launcher-directory-title")?.scrollIntoView({ behavior: "smooth" })}><span>▦</span>الفئات</button>
        <button type="button" onClick={() => props.session ? props.onNavigate("/customer/requests/") : setAuthOpen(true)}><span>▤</span>الطلبات</button>
        <button type="button" onClick={() => props.session ? props.onNavigate("/customer/") : setAuthOpen(true)}><span>◉</span>حسابي</button>
      </nav>

      {selected ? <div className="launcher-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelected(null); }}>
        <section className="launcher-profile glass-dialog" role="dialog" aria-modal="true" aria-label="ملف الحرفي">
          <button className="launcher-close" type="button" onClick={() => setSelected(null)} aria-label="إغلاق">×</button>
          <div className="launcher-profile-mark">{tradeMark(selected.offerings[0]?.title ?? selected.artisan.display_name)}</div>
          <h2>{selected.artisan.display_name}</h2><p>{selected.artisan.commune} · خبرة {selected.artisan.years_experience} سنوات</p>
          {selected.artisan.bio ? <p className="launcher-profile-bio">{selected.artisan.bio}</p> : null}
          <h3>الخدمات</h3>
          {profileLoading ? <p>جارٍ تحميل الملف…</p> : selected.offerings.map(item => <div className="launcher-offering" key={item.offering_id}><strong>{item.title}</strong><span>{item.price_min != null ? `${item.price_min} دج` : "السعر عند الاتفاق"}</span></div>)}
          <button className="launcher-primary" type="button" onClick={() => { setSelected(null); if (props.session) props.onNavigate("/customer/"); else setAuthOpen(true); }}>تواصل واطلب الخدمة</button>
        </section>
      </div> : null}

      {authOpen ? <div className="launcher-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setAuthOpen(false); }}>
        <section className="launcher-auth glass-dialog" role="dialog" aria-modal="true" aria-label="تسجيل الدخول إلى أمال">
          <button className="launcher-close" type="button" onClick={() => setAuthOpen(false)} aria-label="إغلاق">×</button>
          <span className="launcher-auth-mark">أ</span><h2>{authMode === "login" ? "مرحباً بعودتك" : "انضم إلى أمال"}</h2><p>حساب واحد لاكتشاف الخدمات والتواصل مع الحرفيين.</p>
          {props.authLoading ? <p role="status">جارٍ التحقق من الجلسة…</p> : null}
          <EmailPasswordLogin roles={["customer"]} onAuthenticated={session => { props.onAuthenticated(session); setAuthOpen(false); }} />
          <SocialAuthButtons roles={["customer"]} providers={["google"]} onAuthenticated={session => { props.onAuthenticated(session); setAuthOpen(false); }} />
          <button className="launcher-mode-switch" type="button" onClick={() => setAuthMode(value => value === "login" ? "register" : "login")}>{authMode === "login" ? "إنشاء حساب جديد" : "لدي حساب بالفعل"}</button>
        </section>
      </div> : null}
    </main>
  );
}
