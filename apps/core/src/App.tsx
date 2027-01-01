import { useEffect, useState, type FormEvent } from "react";
import {
  AmalAppNavigation,
  AmalBrandMark,
  EmailPasswordLogin,
  SocialAuthButtons,
  api,
  isAdminRole,
  logout,
  type AmalSession,
} from "@amal/ui";
import InstallButton from "./InstallButton";
import UnifiedWorkspace from "./UnifiedWorkspace";
import { useCoreApp } from "./useCoreApp";

type WorkspaceId = "customer" | "artisan" | "admin";
type Category = { id: string; nameAr: string };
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
  artisan: Pick<ArtisanPreview, "user_id" | "display_name" | "bio" | "commune" | "years_experience" | "is_available">;
  offerings: Array<{
    offering_id: string;
    title: string;
    description: string | null;
    price_min: number | null;
    price_max: number | null;
  }>;
};
type ArtisanDirectoryResponse = { artisans: ArtisanPreview[]; hasMore?: boolean; nextOffset?: number };

function professionIcon(title: string): string {
  const value = title.toLocaleLowerCase("ar");
  if (/كهرب|إلكتر|الكتر/.test(value)) return "ϟ";
  if (/سباك|مياه|تسرب/.test(value)) return "⌁";
  if (/نجار|خشب/.test(value)) return "⌑";
  if (/دهان|طلاء|صباغ/.test(value)) return "◒";
  if (/خياط|خياطة|ملابس/.test(value)) return "✂";
  if (/حداد|لحام|حديد/.test(value)) return "⚒";
  if (/بناء|بلاط|ترميم/.test(value)) return "▦";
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

export default function App() {
  const { session, authLoading, authError, activeApp, navigateToWorkspace, continueToDestination, onAuthenticated } = useCoreApp();
  const roles = session?.user.roles ?? [];
  const isAdmin = isAdminRole(roles);
  const activeAppAllowed = activeApp === "customer" ? roles.includes("customer")
    : activeApp === "artisan" ? roles.includes("artisan")
    : activeApp === "admin" ? isAdmin
    : Boolean(activeApp && roles.length > 0);
  const isPublicWorkspace = activeApp === "reels";

  const [artisans, setArtisans] = useState<ArtisanPreview[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [directoryError, setDirectoryError] = useState("");
  const [activeTab, setActiveTab] = useState<"home" | "categories">("home");
  const [authOpen, setAuthOpen] = useState(false);
  const [pendingWorkspace, setPendingWorkspace] = useState<WorkspaceId | "account" | null>(null);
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
    setLoading(offset === 0);
    setLoadingMore(offset > 0);
    setDirectoryError("");
    const params = new URLSearchParams({ limit: "12", offset: String(offset) });
    if (appliedQuery.trim().length >= 2) params.set("q", appliedQuery.trim());
    if (categoryId) params.set("categoryId", categoryId);
    void api<ArtisanDirectoryResponse>("/api/v1/artisans?" + params.toString())
      .then(result => {
        if (!active) return;
        const batch = result.artisans ?? [];
        setArtisans(current => offset === 0 ? batch : [
          ...current,
          ...batch.filter(item => !current.some(existing => existing.user_id === item.user_id && existing.offering_id === item.offering_id)),
        ]);
        setHasMore(result.hasMore ?? batch.length === 12);
      })
      .catch(error => {
        if (!active) return;
        if (offset === 0) setArtisans([]);
        setDirectoryError(error instanceof Error ? error.message : "تعذر تحميل الحرفيين حالياً.");
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setLoadingMore(false);
        }
      });
    return () => { active = false; };
  }, [offset, appliedQuery, categoryId]);

  useEffect(() => {
    if (!session || !pendingWorkspace) return;
    const destination = pendingWorkspace === "account" ? accountWorkspace(session)
      : pendingWorkspace === "customer" && session.user.roles.includes("artisan") ? "artisan"
      : pendingWorkspace;
    setPendingWorkspace(null);
    if (destination) void continueToDestination("/" + destination + "/", session);
  }, [session, pendingWorkspace, continueToDestination]);

  useEffect(() => {
    if (!authOpen && !selectedArtisan) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAuthOpen(false);
        setSelectedArtisan(null);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [authOpen, selectedArtisan]);

  function submitSearch(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setOffset(0);
    setAppliedQuery(query.trim());
    setActiveTab("home");
  }

  function chooseCategory(category: Category): void {
    setCategoryId(current => current === category.id ? "" : category.id);
    setQuery("");
    setAppliedQuery("");
    setOffset(0);
    setActiveTab("home");
  }

  function openWorkspace(workspace: WorkspaceId | "account"): void {
    if (!session) {
      setPendingWorkspace(workspace === "account" ? null : workspace);
      setAuthOpen(true);
      return;
    }
    const destination = workspace === "account" ? accountWorkspace(session)
      : workspace === "customer" && session.user.roles.includes("artisan") ? "artisan"
      : workspace;
    if (destination) void continueToDestination("/" + destination + "/", session);
    else setAuthOpen(true);
  }

  function handleAuthenticated(nextSession: AmalSession): void {
    onAuthenticated(nextSession);
    setAuthOpen(false);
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

  if (activeApp && ((session && activeAppAllowed) || isPublicWorkspace)) {
    return (
      <main className="amal-home amal-workspace-home" dir="rtl">
        <header className="amal-unified-header">
          <a className="amal-unified-brand" href="/" onClick={event => { event.preventDefault(); navigateToWorkspace(null); }}>
            <span className="amal-unified-mark"><AmalBrandMark size={23} /></span>
            <span>أمال</span>
          </a>
          <span className="amal-unified-caption">منصة واحدة · تجربة متصلة</span>
          {session
            ? <button type="button" className="amal-unified-logout" onClick={() => { void logout(); }}>تسجيل الخروج</button>
            : <button type="button" className="amal-unified-logout" onClick={() => navigateToWorkspace(null)}>الرئيسية</button>}
        </header>
        <AmalAppNavigation currentApp={activeApp} roles={roles} onNavigate={url => continueToDestination(url, session)} />
        <UnifiedWorkspace appId={activeApp} onNavigate={url => { void continueToDestination(url, session); }} />
      </main>
    );
  }

  return (
    <main className="amal-home android-launcher" dir="rtl">
      <div className="android-wallpaper" aria-hidden="true"><i /><i /><i /><i /></div>

      <header className="android-launcher-header">
        <a className="android-brand" href="/" onClick={event => event.preventDefault()} aria-label="أمال، الرئيسية">
          <span className="android-brand-icon"><AmalBrandMark size={25} /></span>
          <span>أمال</span>
        </a>
        <div className="android-header-actions">
          <InstallButton />
          {session
            ? <button className="android-login-trigger" type="button" onClick={() => { void logout(); }}>خروج</button>
            : <button className="android-login-trigger" type="button" onClick={() => { setPendingWorkspace(null); setAuthOpen(true); }}>دخول</button>}
        </div>
      </header>

      <section className="android-directory" aria-label="دليل الحرفيين">
        <div className="android-directory-heading">
          <div>
            <span>أمال · خدمات أقرب إليك</span>
            <h1>{appliedQuery ? "نتائج البحث" : categoryId ? (categories.find(item => item.id === categoryId)?.nameAr ?? "الحرفيون") : "حرفيون من حولك"}</h1>
          </div>
          <span className="android-artisan-count">{artisans.length.toLocaleString("ar-DZ")}</span>
        </div>

        {activeTab === "categories" ? (
          <div className="android-category-strip" aria-label="فئات الحرفيين">
            {categories.map(category => (
              <button
                type="button"
                key={category.id}
                className={categoryId === category.id ? "is-selected" : ""}
                onClick={() => chooseCategory(category)}
              >
                {category.nameAr}
              </button>
            ))}
            {!categories.length ? <span>لا توجد فئات متاحة حالياً.</span> : null}
          </div>
        ) : null}

        {authError ? <p className="android-error" role="alert">{authError}</p> : null}
        {directoryError ? <p className="android-error" role="alert">{directoryError}</p> : null}
        {loading && !artisans.length ? <p className="android-loading" role="status">جارٍ تحميل الحرفيين…</p> : null}
        {!loading && !directoryError && !artisans.length ? <p className="android-empty">لا توجد نتائج حالياً. جرّب مهنة أخرى.</p> : null}

        <div className="android-artisan-grid">
          {artisans.map(artisan => (
            <button
              className="android-artisan"
              type="button"
              key={artisan.user_id + ":" + artisan.offering_id}
              onClick={() => void openProfile(artisan)}
              aria-label={"ملف " + artisan.display_name + "، " + artisan.title}
            >
              <span className="android-app-icon">
                {artisan.avatar_url || artisan.image_url
                  ? <img src={artisan.avatar_url ?? artisan.image_url ?? ""} alt="" loading="lazy" decoding="async" />
                  : <span aria-hidden="true">{professionIcon(artisan.title)}</span>}
                {artisan.is_available ? <i className="android-available-dot" aria-label="متاح" /> : null}
              </span>
              <strong>{artisan.display_name}</strong>
              <small>{artisan.title}</small>
            </button>
          ))}
        </div>

        {hasMore ? (
          <button className="android-load-more" type="button" disabled={loadingMore} onClick={() => setOffset(value => value + 12)}>
            {loadingMore ? "جارٍ التحميل…" : "عرض المزيد"}
          </button>
        ) : null}
      </section>

      <form className="android-search" role="search" onSubmit={submitSearch}>
        <span aria-hidden="true">⌕</span>
        <input
          aria-label="ابحث عن حرفي أو خدمة"
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="بحث عن حرفي أو مهنة"
        />
        <button type="submit" aria-label="بحث">بحث</button>
      </form>

      <nav className="android-dock" aria-label="التنقل الرئيسي">
        <button type="button" className={activeTab === "home" ? "is-active" : ""} aria-current={activeTab === "home" ? "page" : undefined} onClick={() => { setActiveTab("home"); setCategoryId(""); setOffset(0); }}>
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
        <div className="android-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setAuthOpen(false); }}>
          <section className="android-auth glass-dialog" role="dialog" aria-modal="true" aria-label="تسجيل الدخول إلى أمال">
            <button className="android-close" type="button" onClick={() => setAuthOpen(false)} aria-label="إغلاق">×</button>
            <span className="android-auth-mark"><AmalBrandMark size={27} /></span>
            <h2>مرحباً بك في أمال</h2>
            <p>سجّل الدخول لمتابعة طلباتك والتواصل مع الحرفيين.</p>
            {authLoading ? <p role="status">جارٍ التحقق من الجلسة…</p> : null}
            <EmailPasswordLogin roles={[]} onAuthenticated={handleAuthenticated} />
            <SocialAuthButtons roles={[]} providers={["google"]} onAuthenticated={handleAuthenticated} />
          </section>
        </div>
      ) : null}

      {selectedArtisan ? (
        <div className="android-overlay android-profile-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) closeProfile(); }}>
          <section className="android-profile glass-dialog" role="dialog" aria-modal="true" aria-label={"ملف الحرفي " + selectedArtisan.display_name}>
            <button className="android-close" type="button" onClick={closeProfile} aria-label="إغلاق">×</button>
            <span className="android-profile-icon">{professionIcon(selectedArtisan.title)}</span>
            <span className="android-profile-kicker">حرفي على أمال</span>
            <h2>{profile?.artisan.display_name ?? selectedArtisan.display_name}</h2>
            <p>{selectedArtisan.title} · {profile?.artisan.commune ?? selectedArtisan.commune}</p>
            {profileLoading ? <p role="status">جارٍ تحميل الملف…</p> : null}
            {profileError ? <p className="android-error" role="alert">{profileError}</p> : null}
            {profile ? (
              <>
                <div className="android-profile-bio">{profile.artisan.bio || selectedArtisan.description || "حرفي مسجل على منصة أمال."}</div>
                <div className="android-profile-meta">
                  <span>{profile.artisan.years_experience} سنوات خبرة</span>
                  <span>{profile.artisan.is_available ? "متاح لاستقبال الطلبات" : "غير متاح حالياً"}</span>
                </div>
                <h3>الخدمات</h3>
                {profile.offerings.length ? profile.offerings.map(item => (
                  <div className="android-offering" key={item.offering_id}>
                    <div><strong>{item.title}</strong>{item.description ? <p>{item.description}</p> : null}</div>
                    <span>{formatPrice(item.price_min)}</span>
                  </div>
                )) : <p>لم يضف خدمات أخرى بعد.</p>}
              </>
            ) : null}
            <button className="android-primary" type="button" onClick={() => { closeProfile(); openWorkspace("customer"); }}>
              طلب خدمة من هذا الحرفي
            </button>
          </section>
        </div>
      ) : null}
    </main>
  );
}
