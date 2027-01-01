import { useEffect, useState, type FormEvent } from "react";
import {
  AmalBrandMark,
  EmailPasswordLogin,
  SocialAuthButtons,
  api,
  isAdminRole,
  logout,
  safeMediaUrl,
  type AmalSession,
} from "@amal/ui";
import InstallButton from "./InstallButton";

type ArtisanPreview = {
  user_id: string;
  display_name: string;
  bio: string | null;
  commune: string;
  years_experience: number;
  is_available: number;
  is_showcase: number;
  offering_id: string;
  title: string;
  description: string | null;
  price_min: number | null;
  price_max: number | null;
  avatar_url?: string | null;
  image_url?: string | null;
};

type ArtisanProfile = {
  artisan: {
    user_id: string;
    display_name: string;
    bio: string | null;
    commune: string;
    years_experience: number;
    is_available: number;
  };
  offerings: Array<{
    offering_id: string;
    title: string;
    description: string | null;
    price_min: number | null;
    price_max: number | null;
  }>;
};

type Category = { id: string; nameAr: string };

type WorkspaceId = "customer" | "artisan" | "admin";

function professionIcon(title: string): string {
  const value = title.toLocaleLowerCase("ar");
  if (/كهرب|إلكتر|الكتر/.test(value)) return "ϟ";
  if (/سباك|مياه|تسرب/.test(value)) return "⌁";
  if (/نجار|خشب/.test(value)) return "⌑";
  if (/دهان|طلاء|صباغ/.test(value)) return "◒";
  if (/خياط|خياطة|ملابس/.test(value)) return "✂";
  if (/حداد|لحام|حديد/.test(value)) return "⚒";
  if (/بناء|بلاط|ترميم|بناء/.test(value)) return "▦";
  if (/تنظيف/.test(value)) return "✧";
  if (/تكييف|تبريد/.test(value)) return "❄";
  if (/ميكانيك|سيارات/.test(value)) return "⚙";
  if (/حلاقة|تجميل/.test(value)) return "✂";
  if (/طبخ|حلويات|مخبوز/.test(value)) return "✿";
  return "أ";
}

function accountWorkspace(session: AmalSession): WorkspaceId | null {
  const roles = session.user.roles ?? [];
  if (roles.includes("artisan")) return "artisan";
  if (roles.includes("customer")) return "customer";
  if (isAdminRole(roles)) return "admin";
  return null;
}

function formatPrice(value: number | null): string {
  return value == null ? "السعر بالاتفاق" : "ابتداءً من " + value.toLocaleString("ar-DZ") + " دج";
}

export default function CoreLauncher(props: {
  session: AmalSession | null;
  sponsored?: unknown[];
  authLoading: boolean;
  authError: string;
  onAuthenticated: (session: AmalSession) => void;
  onNavigate: (path: string) => void;
}) {
  const [artisans, setArtisans] = useState<ArtisanPreview[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [limit, setLimit] = useState(12);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [directoryError, setDirectoryError] = useState("");
  const [activeTab, setActiveTab] = useState<"home" | "categories">("home");
  const [authOpen, setAuthOpen] = useState(false);
  const [pendingWorkspace, setPendingWorkspace] = useState<WorkspaceId | "account" | null>(null);
  const [accessError, setAccessError] = useState("");
  const [selectedArtisan, setSelectedArtisan] = useState<ArtisanPreview | null>(null);
  const [profile, setProfile] = useState<ArtisanProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");

  useEffect(() => {
    let active = true;
    void api<{ categories: Category[] }>("/api/v1/catalog/categories")
      .then(result => { if (active) setCategories(result.categories ?? []); })
      .catch(() => { if (active) setCategories([]); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(limit === 12);
    setLoadingMore(limit > 12);
    setDirectoryError("");
    const params = new URLSearchParams();
    params.set("limit", String(limit));
    if (appliedQuery.trim().length >= 2) params.set("q", appliedQuery.trim());
    if (categoryId) params.set("categoryId", categoryId);
    void api<{ artisans: ArtisanPreview[] }>("/api/v1/artisans?" + params.toString())
      .then(result => {
        if (active) setArtisans(result.artisans ?? []);
      })
      .catch(error => {
        if (active) {
          setArtisans([]);
          setDirectoryError(error instanceof Error ? error.message : "تعذر تحميل الحرفيين حالياً.");
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setLoadingMore(false);
        }
      });
    return () => { active = false; };
  }, [limit, appliedQuery, categoryId]);

  useEffect(() => {
    if (!props.session || !pendingWorkspace) return;
    const destination = pendingWorkspace === "account" ? accountWorkspace(props.session) : pendingWorkspace;
    setPendingWorkspace(null);
    const roles = props.session.user.roles ?? [];
    const allowed = destination === "customer" ? roles.includes("customer")
      : destination === "artisan" ? roles.includes("artisan")
      : destination === "admin" ? isAdminRole(roles)
      : false;
    if (destination && allowed) {
      props.onNavigate("/" + destination + "/");
    } else {
      setAccessError("هذا الإجراء غير متاح لنوع الحساب الحالي.");
    }
  }, [props.session, pendingWorkspace, props.onNavigate]);

  function submitSearch(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setLimit(12);
    setAppliedQuery(query.trim());
    setActiveTab("home");
  }

  function chooseCategory(category: Category): void {
    setCategoryId(category.id);
    setQuery("");
    setAppliedQuery("");
    setLimit(12);
    setActiveTab("home");
  }

  function openWorkspace(workspace: WorkspaceId | "account"): void {
    setAccessError("");
    if (!props.session) {
      setPendingWorkspace(workspace);
      setAuthOpen(true);
      return;
    }
    const destination = workspace === "account" ? accountWorkspace(props.session) : workspace;
    const roles = props.session.user.roles ?? [];
    const allowed = destination === "customer" ? roles.includes("customer")
      : destination === "artisan" ? roles.includes("artisan")
      : destination === "admin" ? isAdminRole(roles)
      : false;
    if (destination && allowed) props.onNavigate("/" + destination + "/");
    else setAccessError("هذا الإجراء غير متاح لنوع الحساب الحالي.");
  }

  async function openProfile(artisan: ArtisanPreview): Promise<void> {
    setSelectedArtisan(artisan);
    setProfile(null);
    setProfileError("");
    setProfileLoading(true);
    try {
      const result = await api<ArtisanProfile>(
        "/api/v1/artisans/" + encodeURIComponent(artisan.user_id) + "/profile",
      );
      setProfile(result);
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : "تعذر تحميل ملف الحرفي.");
    } finally {
      setProfileLoading(false);
    }
  }

  function closeProfile(): void {
    setSelectedArtisan(null);
    setProfile(null);
    setProfileError("");
  }

  const visibleArtisans = artisans;
  const hasMore = artisans.length >= limit && limit < 100;

  return (
    <main className="launcher core-launcher" dir="rtl">
      <div className="launcher-atmosphere" aria-hidden="true"><i /><i /><i /><i /></div>

      <header className="launcher-header">
        <a className="launcher-brand" href="/" onClick={event => event.preventDefault()} aria-label="أمال، الرئيسية">
          <span className="launcher-brand-mark"><AmalBrandMark size={23} /></span>
          <span>أمال</span>
        </a>
        <span className="launcher-header-note">حرفيون موثوقون · خدمات أقرب إليك</span>
        <div className="launcher-header-actions">
          <InstallButton />
          {props.session
            ? <button className="launcher-login-trigger" type="button" onClick={() => { void logout(); }}>خروج</button>
            : <button className="launcher-login-trigger" type="button" onClick={() => { setPendingWorkspace(null); setAuthOpen(true); }}>دخول</button>}
        </div>
      </header>

      <section className="launcher-hero">
        <p className="launcher-eyebrow">أهلاً بك في أمال</p>
        <h1>اعثر على <em>الحرفي المناسب.</em></h1>
        <p className="launcher-subtitle">اكتشف أصحاب المهارات من حولك، شاهد تخصصاتهم وتواصل معهم بسهولة.</p>
        <form className="launcher-search" role="search" onSubmit={submitSearch}>
          <span aria-hidden="true">⌕</span>
          <input
            aria-label="ابحث عن حرفي أو خدمة"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="ما الخدمة التي تبحث عنها؟"
          />
          <button type="submit" aria-label="بحث">بحث</button>
        </form>
      </section>

      {activeTab === "categories" ? (
        <section className="launcher-categories" aria-label="فئات الحرفيين">
          <div className="launcher-section-heading">
            <div><span>اكتشف حسب التخصص</span><h2>الفئات</h2></div>
            <button type="button" className="launcher-reset" onClick={() => { setCategoryId(""); setLimit(12); setActiveTab("home"); }}>كل الحرفيين</button>
          </div>
          <div className="launcher-category-list">
            {categories.map(category => (
              <button type="button" key={category.id} onClick={() => chooseCategory(category)}>
                <span aria-hidden="true">✳</span>{category.nameAr}
              </button>
            ))}
            {!categories.length ? <p className="launcher-empty">لا توجد فئات متاحة حالياً.</p> : null}
          </div>
        </section>
      ) : null}

      <section className="launcher-directory" aria-label="دليل الحرفيين">
        <div className="launcher-section-heading">
          <div>
            <span>دليل أمال</span>
            <h2>{appliedQuery ? "نتائج البحث" : categoryId ? (categories.find(item => item.id === categoryId)?.nameAr ?? "الحرفيون") : "حرفيون من حولك"}</h2>
          </div>
          <span className="launcher-live-dot">{visibleArtisans.length.toLocaleString("ar-DZ")} حرفي</span>
        </div>

        {props.authError || accessError ? <p className="launcher-error" role="alert">{accessError || props.authError}</p> : null}
        {directoryError ? <p className="launcher-error" role="alert">{directoryError}</p> : null}
        {loading ? <p className="launcher-loading" role="status">جارٍ تحميل الحرفيين…</p> : null}
        {!loading && !directoryError && !visibleArtisans.length ? <p className="launcher-empty">لا توجد نتائج حالياً. جرّب تخصصاً أو كلمة بحث أخرى.</p> : null}

        <div className="artisan-launcher-grid">
          {visibleArtisans.map(artisan => {
            const image = safeMediaUrl(artisan.avatar_url ?? artisan.image_url);
            return (
              <button
                className="artisan-launcher-card"
                type="button"
                key={artisan.user_id + ":" + artisan.offering_id}
                onClick={() => void openProfile(artisan)}
                aria-label={"ملف " + artisan.display_name + "، " + artisan.title}
              >
                <span className="artisan-launcher-icon">
                  {image
                    ? <img src={image} alt="" loading="lazy" decoding="async" />
                    : <span aria-hidden="true">{professionIcon(artisan.title)}</span>}
                  {artisan.is_available ? <i className="artisan-availability-dot" aria-label="متاح" /> : null}
                </span>
                <strong>{artisan.display_name}</strong>
                <small>{artisan.title}</small>
                <span className="artisan-launcher-location">{artisan.commune}</span>
              </button>
            );
          })}
        </div>

        {hasMore && !loading ? (
          <button className="launcher-load-more" type="button" disabled={loadingMore} onClick={() => setLimit(value => Math.min(100, value + 12))}>
            {loadingMore ? "جارٍ تحميل المزيد…" : "عرض المزيد"}
          </button>
        ) : null}
      </section>

      <nav className="launcher-bottom-nav" aria-label="التنقل الرئيسي">
        <button type="button" className={activeTab === "home" ? "is-active" : ""} aria-current={activeTab === "home" ? "page" : undefined} onClick={() => { setActiveTab("home"); setCategoryId(""); setLimit(12); }}>
          <span aria-hidden="true">⌂</span><small>الرئيسية</small>
        </button>
        <button type="button" className={activeTab === "categories" ? "is-active" : ""} aria-current={activeTab === "categories" ? "page" : undefined} onClick={() => setActiveTab("categories")}>
          <span aria-hidden="true">▦</span><small>الفئات</small>
        </button>
        <button type="button" onClick={() => openWorkspace("customer")}>
          <span aria-hidden="true">▤</span><small>الطلبات</small>
        </button>
        <button type="button" onClick={() => openWorkspace("account")}>
          <span aria-hidden="true">◉</span><small>حسابي</small>
        </button>
      </nav>

      {authOpen ? (
        <div className="launcher-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setAuthOpen(false); }}>
          <section className="launcher-auth glass-dialog" role="dialog" aria-modal="true" aria-label="تسجيل الدخول إلى أمال">
            <button className="launcher-close" type="button" onClick={() => setAuthOpen(false)} aria-label="إغلاق">×</button>
            <span className="launcher-auth-mark"><AmalBrandMark size={28} /></span>
            <h2>مرحباً بك في أمال</h2>
            <p>سجّل الدخول لمتابعة طلباتك والتواصل مع الحرفيين.</p>
            {props.authLoading ? <p role="status">جارٍ التحقق من الجلسة…</p> : null}
            <EmailPasswordLogin roles={[]} onAuthenticated={session => { props.onAuthenticated(session); setAuthOpen(false); }} />
            <SocialAuthButtons roles={[]} providers={["google"]} onAuthenticated={session => { props.onAuthenticated(session); setAuthOpen(false); }} />
          </section>
        </div>
      ) : null}

      {selectedArtisan ? (
        <div className="launcher-overlay launcher-profile-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) closeProfile(); }}>
          <section className="launcher-profile glass-dialog" role="dialog" aria-modal="true" aria-label={"ملف الحرفي " + selectedArtisan.display_name}>
            <button className="launcher-close" type="button" onClick={closeProfile} aria-label="إغلاق">×</button>
            <span className="launcher-profile-mark" aria-hidden="true">{professionIcon(selectedArtisan.title)}</span>
            <span className="launcher-eyebrow">ملف حرفي على أمال</span>
            <h2>{profile?.artisan.display_name ?? selectedArtisan.display_name}</h2>
            <p>{selectedArtisan.title} · {profile?.artisan.commune ?? selectedArtisan.commune}</p>
            {profileLoading ? <p role="status">جارٍ تحميل الملف…</p> : null}
            {profileError ? <p className="launcher-error" role="alert">{profileError}</p> : null}
            {profile ? (
              <>
                <div className="launcher-profile-bio">{profile.artisan.bio || selectedArtisan.description || "حرفي مسجل على منصة أمال."}</div>
                <div className="launcher-profile-meta">
                  <span>{profile.artisan.years_experience} سنوات خبرة</span>
                  <span>{profile.artisan.is_available ? "متاح لاستقبال الطلبات" : "غير متاح حالياً"}</span>
                </div>
                <h3>الخدمات</h3>
                {profile.offerings.length ? profile.offerings.map(item => (
                  <div className="launcher-offering" key={item.offering_id}>
                    <div><strong>{item.title}</strong>{item.description ? <p>{item.description}</p> : null}</div>
                    <span>{formatPrice(item.price_min)}</span>
                  </div>
                )) : <p>لم يضف خدمات أخرى بعد.</p>}
              </>
            ) : null}
            <button className="launcher-primary" type="button" onClick={() => { closeProfile(); openWorkspace("customer"); }}>
              طلب خدمة من هذا الحرفي
            </button>
          </section>
        </div>
      ) : null}
    </main>
  );
}
