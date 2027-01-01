export type WorkspaceId = "customer" | "artisan" | "admin";
export type Category = { id: string; nameAr: string };

export type ArtisanPreview = {
  user_id: string;
  display_name: string;
  bio: string | null;
  commune: string;
  years_experience: number;
  is_available: number;
  is_showcase: number;
  offering_id: string;
  title: string;
  description: string | null;
  price_min: number | null;
  price_max: number | null;
  avatar_url?: string | null;
  image_url?: string | null;
};

export type ArtisanProfile = {
  artisan: Pick<ArtisanPreview, "user_id" | "display_name" | "bio" | "commune" | "years_experience" | "is_available">;
  offerings: Array<{
    offering_id: string;
    title: string;
    description: string | null;
    price_min: number | null;
    price_max: number | null;
  }>;
};

export type ArtisanDirectoryResponse = {
  artisans: ArtisanPreview[];
  hasMore?: boolean;
  nextOffset?: number;
};
