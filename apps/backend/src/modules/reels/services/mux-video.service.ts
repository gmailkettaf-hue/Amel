import type { Env } from "../../../types";

type MuxUpload = { id: string; url?: string; status: string; asset_id?: string };
type MuxAsset = { id: string; status: string; playback_ids?: Array<{ id: string; policy: string }>; duration?: number; aspect_ratio?: string; errors?: { type?: string; messages?: string[] } };

export class MuxVideoService {
  constructor(private readonly env: Env) {
    if (!env.MUX_TOKEN_ID || !env.MUX_TOKEN_SECRET) throw new Error("Mux Video credentials are not configured");
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const credentials = btoa(`${this.env.MUX_TOKEN_ID}:${this.env.MUX_TOKEN_SECRET}`);
    const response = await fetch(`https://api.mux.com/video/v1${path}`, {
      ...init,
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/json",
        ...init.headers,
      },
    });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Mux API request failed (${response.status}): ${body.slice(0, 300)}`);
    }
    return await response.json() as T;
  }

  async createDirectUpload(recordId: string, ownerId: string, corsOrigin = "https://amal-reels.pages.dev") {
    const result = await this.request<{ data: MuxUpload }>("/uploads", {
      method: "POST",
      body: JSON.stringify({
        cors_origin: corsOrigin,
        timeout: 3600,
        new_asset_settings: {
          playback_policies: ["public"],
          video_quality: "basic",
          passthrough: recordId,
          meta: { external_id: recordId, creator_id: ownerId },
        },
      }),
    });
    if (!result.data.url) throw new Error("Mux did not return a direct upload URL");
    return result.data;
  }

  getUpload(uploadId: string) {
    return this.request<{ data: MuxUpload }>(`/uploads/${encodeURIComponent(uploadId)}`);
  }

  getAsset(assetId: string) {
    return this.request<{ data: MuxAsset }>(`/assets/${encodeURIComponent(assetId)}`);
  }
}
