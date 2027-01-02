import { useEffect, useRef, useState } from "react";
import { api } from "@amal/ui";

export type SponsoredCreative = {
  campaign_id: string;
  creative_id: string;
  title: string;
  destination_url: string;
  asset_url?: string;
  media_type?: "image" | "video";
  impressionToken: string;
  clickToken: string;
};

/** Loads approved active Core creatives and records one impression for the first displayed creative. */
export function useCoreSponsoredInventory() {
  const [sponsored, setSponsored] = useState<SponsoredCreative[]>([]);
  const requestVersionRef = useRef(0);
  const impressionTokenRef = useRef("");

  useEffect(() => {
    const requestVersion = ++requestVersionRef.current;
    void api<{ items: SponsoredCreative[] }>("/api/v1/advertising/inventory?surface=core")
      .then(result => {
        if (requestVersion !== requestVersionRef.current) return;
        setSponsored(result.items);
        const first = result.items[0];
        if (first && impressionTokenRef.current !== first.impressionToken) {
          impressionTokenRef.current = first.impressionToken;
          void api("/api/v1/advertising/events", { method: "POST", body: JSON.stringify({ trackingToken: first.impressionToken }) })
            .catch(error => console.error("AMAL sponsored impression tracking failed:", error instanceof Error ? error.name : "UnknownError"));
        }
      })
      .catch(error => {
        console.error("AMAL sponsored inventory request failed:", error instanceof Error ? error.name : "UnknownError");
        if (requestVersion === requestVersionRef.current) setSponsored([]);
      });
    return () => { requestVersionRef.current += 1; };
  }, []);

  return { sponsored, setSponsored };
}
