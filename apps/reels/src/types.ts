export type Reel = {
  reel_id: string;
  publisher_id: string;
  publisher_type: string;
  media_asset_id: string;
  caption: string | null;
  published_at: number;
  like_count: number;
  view_count: number;
  comment_count: number;
  media_url?: string | null;
  poster_url?: string | null;
};

export type ReelComment = { id: string; user_id: string; body: string; created_at: number };

export type LibraryReel = {
  id: string;
  caption: string | null;
  publication_state: string;
  distribution_state: string;
  created_at: number;
  is_free: number;
};

export type SponsoredReelCreative = {
  campaign_id: string;
  creative_id: string;
  title: string;
  destination_url: string;
  impressionToken: string;
  clickToken: string;
};
