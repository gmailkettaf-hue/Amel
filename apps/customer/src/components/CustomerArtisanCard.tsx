import type { Artisan } from "../types";

type CustomerArtisanCardProps = {
  artisan: Artisan;
  isCustomer: boolean;
  isFavorite: boolean;
  busy: boolean;
  onToggleFavorite: (artisanId: string) => void;
};

export default function CustomerArtisanCard({
  artisan,
  isCustomer,
  isFavorite,
  busy,
  onToggleFavorite,
}: CustomerArtisanCardProps) {
  return (
    <article className="artisan-card">
      <div className="avatar avatar-placeholder">
        <svg className="avatar-placeholder-icon" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
          <circle cx="32" cy="21" r="12" fill="currentColor" />
          <path d="M10 57c1.8-13.2 10.2-20 22-20s20.2 6.8 22 20H10Z" fill="currentColor" />
        </svg>
        <span className="avatar-availability" aria-label={artisan.is_available ? "متاح" : "غير متاح"} title={artisan.is_available ? "متاح" : "غير متاح"} style={{ backgroundColor: artisan.is_available ? "#16a34a" : "#9ca3af" }} />
      </div>
      <a className="card-content" href={`/customer/artisans/${encodeURIComponent(artisan.user_id)}`}>
        <div className="card-title"><h3>{artisan.display_name}</h3><span>{artisan.commune}</span></div>
        <b>{artisan.title}</b>
        <p>{artisan.bio || artisan.description || "حرفي مسجل على منصة أمال"}</p>
        <small>{artisan.years_experience} سنوات خبرة</small>
      </a>
      <div className="price">{artisan.price_min != null ? `من ${artisan.price_min} دج` : "السعر بالاتفاق"}</div>
      <a className="ghost" href={`/customer/artisans/${encodeURIComponent(artisan.user_id)}`}>عرض الملف والتواصل</a>
      {isCustomer && !artisan.is_showcase && (
        <button type="button" className="ghost" disabled={busy} onClick={event => { event.stopPropagation(); onToggleFavorite(artisan.user_id); }}>
          {isFavorite ? "إزالة من المفضّلة" : "إضافة للمفضّلة"}
        </button>
      )}
    </article>
  );
}
