export type Section = "overview" | "campaigns" | "creatives" | "reports" | "review" | "settings";
export type Campaign = {
  id: string; name: string; objective: "awareness" | "traffic" | "leads";
  budget_minor: number; starts_at: number; ends_at: number; status: string;
  review_note?: string | null; created_at: number;
};
export type Creative = {
  id: string; title: string; asset_id: string; destination_url: string;
  status: string; media_type?: "image" | "video" | null; review_note?: string | null; created_at: number;
};
export type ReviewCreative = { id: string; title: string; asset_id: string; destination_url: string; status: string; media_type?: "image" | "video" | null; review_note?: string | null };
export type ReviewCampaign = Campaign & { owner_id: string; creative_count: number; creatives: ReviewCreative[] };
export type Report = { campaignId: string; events: { event_type: string; surface: string; total: number }[] };
