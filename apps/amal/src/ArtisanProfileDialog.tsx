import { useEffect, useState } from "react";
import { api, safeMediaUrl } from "@amal/ui";
import type { ArtisanPreview, ArtisanProfile } from "./artisanDirectoryTypes";
import { professionIcon } from "./professionIcon";

function formatPrice(value: number | null): string {
  return value == null ? "السعر بالاتفاق" : "ابتداءً من " + value.toLocaleString("ar-DZ") + " دج";
}

export default function ArtisanProfileDialog(props: {
  artisan: ArtisanPreview;
  onClose: () => void;
  onRequest: () => void;
}) {
  const [profile, setProfile] = useState<ArtisanProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void api<ArtisanProfile>("/api/v1/artisans/" + encodeURIComponent(props.artisan.user_id) + "/profile")
      .then(result => { if (active) setProfile(result); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "تعذر تحميل ملف الحرفي."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [props.artisan.user_id]);

  const image = safeMediaUrl(props.artisan.avatar_url ?? props.artisan.image_url);

  return (
    <div className="android-overlay android-profile-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) props.onClose(); }}>
      <section className="android-profile glass-dialog" role="dialog" aria-modal="true" aria-label={"ملف الحرفي " + props.artisan.display_name}>
        <button className="android-close" type="button" onClick={props.onClose} aria-label="إغلاق">×</button>
        <span className="android-profile-icon">
          {image ? <img src={image} alt="" /> : professionIcon(props.artisan.title)}
        </span>
        <span className="android-profile-kicker">حرفي على أمال</span>
        <h2>{profile?.artisan.display_name ?? props.artisan.display_name}</h2>
        <p>{props.artisan.title} · {profile?.artisan.commune ?? props.artisan.commune}</p>
        {loading ? <p role="status">جارٍ تحميل الملف…</p> : null}
        {error ? <p className="android-error" role="alert">{error}</p> : null}
        {profile ? (
          <>
            <div className="android-profile-bio">{profile.artisan.bio || props.artisan.description || "حرفي مسجل على منصة أمال."}</div>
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
        <button className="android-primary" type="button" onClick={props.onRequest}>طلب خدمة من هذا الحرفي</button>
      </section>
    </div>
  );
}
