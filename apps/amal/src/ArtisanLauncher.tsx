import { useEffect, useState, type FormEvent } from "react";
import { AmalBrandMark, isAdminRole, safeMediaUrl, type AmalSession } from "@amal/ui";
import InstallButton from "./InstallButton";
import ArtisanProfileDialog from "./ArtisanProfileDialog";
import SignInDialog from "./SignInDialog";
import type { ArtisanPreview, WorkspaceId } from "./artisanDirectoryTypes";
import { professionIcon } from "./professionIcon";
import { useArtisanDirectory } from "./useArtisanDirectory";

function accountWorkspace(session: AmalSession): WorkspaceId | null {
  const roles = session.user.roles ?? [];
  if (roles.includes("artisan")) return "artisan";
  if (roles.includes("customer")) return "customer";
  if (isAdminRole(roles)) return "admin";
  return null;
}

type Props = {
  session: AmalSession | null;
  authLoading: boolean;
  authError: string;
  onAuthenticated: (session: AmalSession) => void;
  onNavigate: (path: string) => void;
};

export default function ArtisanLauncher(props: Props) {
  const directory = useArtisanDirectory();
  const [activeTab, setActiveTab] = useState<"home" | "categories">("home");
  const [authOpen, setAuthOpen] = useState(false);
  const [pendingWorkspace, setPendingWorkspace] = useState<WorkspaceId | "account" | null>(null);
  const [selectedArtisan, setSelectedArtisan] = useState<ArtisanPreview | null>(null);
  const [accessError, setAccessError] = useState("");

  useEffect(() => {
    if (!props.session || !pendingWorkspace) return;
    const roles = props.session.user.roles ?? [];
    const destination = pendingWorkspace === "account" ? accountWorkspace(props.session)
      : pendingWorkspace === "customer" && roles.includes("artisan") ? "artisan"
      : pendingWorkspace;
    setPendingWorkspace(null);
    if (destination) props.onNavigate("/" + destination + "/");
    else setAccessError("هذا الحساب لا يملك مساحة عمل مفعّلة.");
  }, [props.session, pendingWorkspace, props.onNavigate]);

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

  function openWorkspace(workspace: WorkspaceId | "account"): void {
    const session = props.session;
    if (!session) {
      setPendingWorkspace(workspace);
      setAuthOpen(true);
      return;
    }
    const roles = session.user.roles ?? [];
    const destination = workspace === "account" ? accountWorkspace(session)
      : workspace === "customer" && roles.includes("artisan") ? "artisan"
      : workspace;
    if (destination) props.onNavigate("/" + destination + "/");
    else setAccessError("هذا الحساب لا يملك مساحة عمل مفعّلة.");
  }

  function handleAuthenticated(session: AmalSession): void {
    props.onAuthenticated(session);
    setAuthOpen(false);
  }

  function submitSearch(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    directory.applySearch();
    setActiveTab("home");
  }

  function chooseCategory(category: Parameters<typeof directory.selectCategory>[0]): void {
    directory.selectCategory(category);
    setActiveTab("home");
  }

  const directoryTitle = activeTab === "categories"
    ? "الفئات"
    : directory.appliedQuery
      ? "نتائج البحث"
      : directory.categoryId
        ? directory.categories.find(item => item.id === directory.categoryId)?.nameAr ?? "الحرفيون"
        : "حرفيون من حولك";
  const directoryCount = activeTab === "categories" ? directory.categories.length : directory.artisans.length;

  return (
    <main className="amal-home android-launcher" dir="rtl">
      <div className="android-wallpaper" aria-hidden="true"><i /><i /><i /><i /></div>

      <header className="android-launcher-header">
        <a className="android-brand" href="/" onClick={event => event.preventDefault()} aria-label="أمال، الرئيسية">
          <span className="android-brand-icon"><AmalBrandMark size={19} /></span>
          <span>أمال</span>
        </a>
        <div className="android-header-actions"><InstallButton /></div>
      </header>

      <section className="android-directory" aria-label="دليل الحرفيين">
        <div className="android-directory-heading">
          <span>{directoryTitle}</span>
          <small>{directoryCount.toLocaleString("ar-DZ")}</small>
        </div>

        {props.authError || accessError || directory.error ? (
          <p className="android-error" role="alert">{accessError || directory.error || props.authError}</p>
        ) : null}
        {directory.loading && !directory.artisans.length && activeTab === "home" ? (
          <p className="android-loading" role="status">جارٍ تحميل الحرفيين…</p>
        ) : null}

        {activeTab === "categories" ? (
          <div className="android-artisan-grid android-category-grid" aria-label="فئات الحرفيين">
            {directory.categories.map(category => (
              <button
                className={"android-artisan" + (directory.categoryId === category.id ? " is-selected" : "")}
                type="button"
                key={category.id}
                onClick={() => chooseCategory(category)}
                aria-label={"فئة " + category.nameAr}
              >
                <span className="android-app-icon"><span aria-hidden="true">{professionIcon(category.nameAr)}</span></span>
                <strong>{category.nameAr}</strong>
              </button>
            ))}
            {!directory.categories.length ? <p className="android-empty">لا توجد فئات متاحة حالياً.</p> : null}
          </div>
        ) : (
          <>
            {!directory.loading && !directory.error && !directory.artisans.length ? (
              <p className="android-empty">لا توجد نتائج حالياً. جرّب مهنة أخرى.</p>
            ) : null}
            <div className="android-artisan-grid">
              {directory.artisans.map(artisan => {
                const image = safeMediaUrl(artisan.avatar_url ?? artisan.image_url);
                return (
                  <button
                    className="android-artisan"
                    type="button"
                    key={artisan.user_id + ":" + artisan.offering_id}
                    onClick={() => setSelectedArtisan(artisan)}
                    aria-label={"ملف " + artisan.display_name + "، " + artisan.title}
                  >
                    <span className="android-app-icon">
                      {image
                        ? <img src={image} alt="" loading="lazy" decoding="async" />
                        : <span aria-hidden="true">{professionIcon(artisan.title)}</span>}
                      {artisan.is_available ? <i className="android-available-dot" aria-label="متاح" /> : null}
                    </span>
                    <strong>{artisan.display_name}</strong>
                    <small>{artisan.title}</small>
                  </button>
                );
              })}
            </div>
            {directory.hasMore ? (
              <button className="android-load-more" type="button" disabled={directory.loadingMore} onClick={directory.loadMore}>
                {directory.loadingMore ? "جارٍ التحميل…" : "عرض المزيد"}
              </button>
            ) : null}
          </>
        )}
      </section>

      <form className="android-search" role="search" onSubmit={submitSearch}>
        <input
          aria-label="ابحث عن حرفي أو خدمة"
          value={directory.query}
          onChange={event => directory.setQuery(event.target.value)}
          placeholder="بحث عن حرفي أو مهنة"
        />
        <button type="submit" aria-label="بحث"><span aria-hidden="true">⌕</span></button>
      </form>

      <nav className="android-dock" aria-label="التنقل الرئيسي">
        <button type="button" className={activeTab === "home" ? "is-active" : ""} aria-current={activeTab === "home" ? "page" : undefined} onClick={() => { setActiveTab("home"); directory.clearFilters(); }}>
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
        <SignInDialog
          authLoading={props.authLoading}
          onAuthenticated={handleAuthenticated}
          onClose={() => setAuthOpen(false)}
        />
      ) : null}

      {selectedArtisan ? (
        <ArtisanProfileDialog
          artisan={selectedArtisan}
          onClose={() => setSelectedArtisan(null)}
          onRequest={() => { setSelectedArtisan(null); openWorkspace("customer"); }}
        />
      ) : null}
    </main>
  );
}
