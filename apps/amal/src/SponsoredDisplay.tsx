import { API_BASE, api, safeHttpUrl, safeMediaUrl } from "@amal/ui";
import type { SponsoredCreative } from "./useCoreSponsoredInventory";

function resolveAssetUrl(value?: string): string | undefined {
  const safe = safeMediaUrl(value);
  if (!safe) return undefined;
  return safe.startsWith("/") ? `${API_BASE}${safe}` : safe;
}

export function SponsoredDisplay({ creative }: { creative?: SponsoredCreative }) {
  const destinationUrl = safeHttpUrl(creative?.destination_url);
  const assetUrl = resolveAssetUrl(creative?.asset_url);
  const isVideo = creative?.media_type === "video";
  const content = (
    <>
      {assetUrl && isVideo ? <video className="ad-media" src={assetUrl} muted playsInline autoPlay loop preload="metadata" aria-label={creative?.title || "إعلان ممول"} /> : null}
      {assetUrl && !isVideo ? <img className="ad-media" src={assetUrl} alt={creative?.title || "إعلان ممول"} loading="lazy" decoding="async" /> : null}
      {!assetUrl ? <div className="ad-art" aria-hidden="true"><div className="art-sun" /><div className="art-ring art-ring-one" /><div className="art-ring art-ring-two" /><div className="art-tile art-tile-one" /><div className="art-tile art-tile-two" /><div className="art-orb" /><span className="art-word">AMAL</span></div> : null}
    </>
  );
  return (
    <section className="ad-space" aria-labelledby="ad-heading">
      <div className="ad-header">
        <div><span className="section-kicker">مساحة العرض</span><h2 id="ad-heading">اكتشف ما حولك.</h2></div>
        <span className="ad-label"><i /> إعلانات ممولة</span>
      </div>
      <div className="ad-canvas">
        {destinationUrl ? <a className="ad-media-link" href={destinationUrl} target="_blank" rel="noopener noreferrer" onClick={() => {
          void api("/api/v1/advertising/events", { method: "POST", body: JSON.stringify({ trackingToken: creative?.clickToken }) }).catch(error => {
            console.error("AMAL sponsored click tracking failed:", error instanceof Error ? error.name : "UnknownError");
          });
        }}>{content}</a> : content}
        <div className="ad-copy">
          {creative ? <div><span className="ad-overline">إعلان ممول · حملة معتمدة</span><h3>{creative.title}</h3><p>{destinationUrl ? "اكتشف العرض من المعلن مباشرة." : "تفاصيل الإعلان غير متاحة حالياً."}</p></div> :
            <><span className="ad-overline">مساحة مخصصة للحملات</span><h3>أفكار جديدة.<br /><em>فرص أقرب.</em></h3><p>ستظهر هنا الحملات الإعلانية بعد اعتمادها.</p></>}
        </div>
        <span className="ad-corner-mark" aria-hidden="true">أ</span><span className="ad-index">01 / DISPLAY</span>
      </div>
      <div className="ad-bottom"><span>مساحة الإعلانات في أمال</span><span className="ad-bottom-decoration"><i /><i /><i /></span></div>
    </section>
  );
}
