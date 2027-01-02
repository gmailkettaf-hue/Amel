import { useEffect, useState } from "react";
import { API_BASE, api, safeMediaUrl } from "@amal/ui";
import type { ArtisanPreview } from "./artisanDirectoryTypes";

type SubscribedArtisan = Pick<
  ArtisanPreview,
  "user_id" | "display_name" | "bio" | "commune" | "years_experience" | "is_available" | "is_showcase" |
  "offering_id" | "title" | "description" | "price_min" | "price_max" | "image_url"
>;

type Response = { mode?: "subscribed" | "showcase"; items: SubscribedArtisan[] };

export default function SubscribedArtisansStrip(props: { onOpen: (artisan: ArtisanPreview) => void; onOpenAll: () => void }) {
  const [items, setItems] = useState<SubscribedArtisan[]>([]);
  const [mode, setMode] = useState<"subscribed" | "showcase">("showcase");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void api<Response>("/api/v1/artisans/subscribed?limit=12")
      .then(result => {
        if (!active) return;
        setItems(result.items.slice(0, 12));
        setMode(result.mode === "subscribed" ? "subscribed" : "showcase");
      })
      .catch(error => {
        if (active) setItems([]);
        console.warn("AMAL artisans strip unavailable:", error instanceof Error ? error.name : "UnknownError");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function resolveImage(value: string | null | undefined): string | undefined {
    const url = safeMediaUrl(value);
    if (!url) return undefined;
    return url.startsWith("/") ? `${API_BASE}${url}` : url;
  }

  const subscribed = mode === "subscribed";
  return (
    <section className="core-subscribed-artisans" aria-labelledby="core-subscribed-artisans-title" dir="rtl">
      <div className="core-subscribed-artisans-heading">
        <div>
          <span>{subscribed ? "حضور مهني مميز" : "اكتشف حرفيي منطقتك"}</span>
          <h2 id="core-subscribed-artisans-title">{subscribed ? "حرفيون باشتراك شهري" : "حرفيون مقترحون"}</h2>
        </div>
        <div className="core-strip-heading-actions"><span className="core-subscribed-artisans-note">{subscribed ? "اشتراكات نشطة" : "عرض مؤقت حتى تفعيل الاشتراكات"}</span><button type="button" className="core-strip-view-all" onClick={props.onOpenAll}>عرض الكل <span aria-hidden="true">←</span></button></div>
      </div>
      <div className="core-subscribed-artisans-rail" aria-label="ملفات الحرفيين">
        {loading ? (
          <p className="core-subscribed-artisans-loading" role="status">جارٍ تحميل الملفات…</p>
        ) : items.length === 0 ? (
          <p className="core-subscribed-artisans-loading">لا توجد ملفات حرفيين للعرض حالياً.</p>
        ) : items.map(artisan => {
          const image = resolveImage(artisan.image_url);
          return (
            <button
              className="core-subscribed-artisan"
              type="button"
              key={artisan.user_id}
              onClick={() => props.onOpen({
                ...artisan,
                avatar_url: artisan.image_url,
              })}
              aria-label={`فتح ملف ${artisan.display_name}، ${artisan.title}`}
            >
              <span className="core-subscribed-artisan-avatar">
                {image
                  ? <img src={image} alt="" loading="lazy" decoding="async" />
                  : <span className="core-subscribed-artisan-placeholder" aria-hidden="true"><i /><b /></span>}
              </span>
              <strong>{artisan.display_name}</strong>
              <small>{artisan.title}</small>
              <span className="core-subscribed-artisan-badge">{subscribed ? "مشترك" : "مقترح"}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
