import { useEffect, useRef } from "react";
import { api, safeHttpUrl } from "@amal/ui";
import type { SponsoredReelCreative } from "../types";

export default function SponsoredReelCard({ creative }: { creative: SponsoredReelCreative }) {
  const cardRef = useRef<HTMLElement | null>(null);
  const impressionSentRef = useRef(false);
  const destinationUrl = safeHttpUrl(creative.destination_url);

  useEffect(() => {
    const card = cardRef.current;
    if (!card || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(entries => {
      if (impressionSentRef.current || !entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.5)) return;
      impressionSentRef.current = true;
      void api("/api/v1/advertising/events", {
        method: "POST",
        body: JSON.stringify({ trackingToken: creative.impressionToken }),
      }).then(() => observer.disconnect()).catch(error => {
        impressionSentRef.current = false;
        console.warn("AMAL Reels sponsored impression tracking failed:", error instanceof Error ? error.name : "UnknownError");
      });
      }, { threshold: [0.5] });
    observer.observe(card);
    return () => observer.disconnect();
  }, [creative.impressionToken]);

  function recordClick() {
    void api("/api/v1/advertising/events", {
      method: "POST",
      body: JSON.stringify({ trackingToken: creative.clickToken }),
    }).catch(error => {
      console.warn("AMAL Reels sponsored click tracking failed:", error instanceof Error ? error.name : "UnknownError");
    });
  }

  return (
    <article className="sponsored-reel-card" ref={cardRef} aria-label="إعلان ممول">
      <div className="sponsored-reel-visual" aria-hidden="true"><span>أ</span><i>AMAL · SPONSORED</i></div>
      <div className="sponsored-reel-copy">
        <span className="sponsored-reel-label">إعلان ممول</span>
        <h3>{creative.title}</h3>
        <p>محتوى إعلاني معتمد من أمال.</p>
        {destinationUrl ? (
          <a href={destinationUrl} target="_blank" rel="noopener noreferrer" onClick={recordClick}>اكتشف العرض</a>
        ) : <span className="sponsored-reel-unavailable">الرابط غير متاح حالياً</span>}
      </div>
    </article>
  );
}
