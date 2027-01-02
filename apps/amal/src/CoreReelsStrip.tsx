import { useEffect, useState } from "react";
import { API_BASE, api, safeMediaUrl } from "@amal/ui";

export type ReelPreview = {
  reel_id: string;
  caption: string | null;
  publisher_type: string;
  media_url?: string | null;
  poster_url?: string | null;
};

type ReelFeedResponse = { items: ReelPreview[] };

export default function CoreReelsStrip({
  onOpen,
  onOpenAll,
}: {
  onOpen: (reels: ReelPreview[], index: number) => void;
  onOpenAll: () => void;
}) {
  const [items, setItems] = useState<ReelPreview[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void api<ReelFeedResponse>("/api/v1/reels/feed?limit=8")
      .then(result => {
        if (active) setItems(result.items.slice(0, 8));
      })
      .catch(error => {
        if (active) setItems([]);
        console.warn("AMAL home Reels preview unavailable:", error instanceof Error ? error.name : "UnknownError");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  function resolveMedia(value: string | null | undefined): string | undefined {
    const url = safeMediaUrl(value);
    if (!url) return undefined;
    return url.startsWith("/") ? `${API_BASE}${url}` : url;
  }

  return (
    <section className="core-home-reels" aria-labelledby="core-home-reels-title" dir="rtl">
      <div className="core-home-reels-heading">
        <div>
          <span className="core-home-reels-eyebrow">من مجتمع أمال</span>
          <h2 id="core-home-reels-title">لقطات Reels</h2>
        </div>
        <button type="button" className="core-home-reels-all" onClick={onOpenAll}>عرض الكل <span aria-hidden="true">←</span></button>
      </div>
      <div className="core-home-reels-rail" aria-label="مقاطع Reels الأخيرة">
        {loading ? (
          <div className="core-home-reels-loading" role="status" aria-live="polite">جارٍ تحميل المقاطع…</div>
        ) : items.length ? items.map((item, index) => {
          const poster = resolveMedia(item.poster_url);
          return (
            <button
              className="core-home-reel"
              type="button"
              key={item.reel_id}
              onClick={() => onOpen(items, index)}
              aria-label={item.caption?.trim() || `مشاهدة المقطع ${index + 1}`}
            >
              <span className="core-home-reel-poster">
                {poster ? <img src={poster} alt="" loading="lazy" decoding="async" /> : <span className="core-home-reel-fallback" aria-hidden="true">أ</span>}
                <span className="core-home-reel-play" aria-hidden="true">▶</span>
              </span>
              <span className="core-home-reel-caption">{item.caption?.trim() || (item.publisher_type === "artisan" ? "عمل حرفي جديد" : "من مجتمع أمال")}</span>
            </button>
          );
        }) : (
          <button className="core-home-reel core-home-reel--discover" type="button" onClick={onOpenAll} aria-label="اكتشف Reels">
            <span className="core-home-reel-poster">
              <span className="core-home-reel-fallback" aria-hidden="true">▶</span>
              <span className="core-home-reel-play" aria-hidden="true">▶</span>
            </span>
            <span className="core-home-reel-caption">اكتشف المقاطع</span>
          </button>
        )}
      </div>
    </section>
  );
}
