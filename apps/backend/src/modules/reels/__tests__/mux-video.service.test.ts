import { afterEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../../../types";
import { MuxVideoService } from "../services/mux-video.service";

const credentials = { MUX_TOKEN_ID: "mux-test-id", MUX_TOKEN_SECRET: "mux-test-secret" } as Env;

describe("MuxVideoService", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("requires both server-side credentials", () => {
    expect(() => new MuxVideoService({} as Env)).toThrow("Mux Video credentials are not configured");
    expect(() => new MuxVideoService({ MUX_TOKEN_ID: "id" } as Env)).toThrow("Mux Video credentials are not configured");
  });

  it("creates a direct upload with owner metadata and returns the upload URL", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: { id: "upload-1", url: "https://uploads.mux.com/upload-1", status: "waiting" },
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await new MuxVideoService(credentials).createDirectUpload("reel-1", "owner-1");
    expect(result.id).toBe("upload-1");
    expect(result.url).toContain("uploads.mux.com");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.mux.com/video/v1/uploads");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Authorization")).toMatch(/^Basic /);
    const body = JSON.parse(String(init.body)) as {
      cors_origin: string; new_asset_settings: { passthrough: string; meta: { creator_id: string } };
    };
    expect(body.cors_origin).toBe("https://amal-reels.pages.dev");
    expect(body.new_asset_settings.passthrough).toBe("reel-1");
    expect(body.new_asset_settings.meta.creator_id).toBe("owner-1");
  });

  it("rejects an upload response without a direct upload URL", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      data: { id: "upload-2", status: "waiting" },
    }), { status: 200, headers: { "Content-Type": "application/json" } })));
    await expect(new MuxVideoService(credentials).createDirectUpload("reel-2", "owner-2"))
      .rejects.toThrow("Mux did not return a direct upload URL");
  });

  it("retrieves upload and asset details using encoded identifiers", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { id: "upload/a", status: "asset_created", asset_id: "asset-1" } }), {
        status: 200, headers: { "Content-Type": "application/json" },
      }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { id: "asset-1", status: "ready", playback_ids: [{ id: "play-1", policy: "public" }] } }), {
        status: 200, headers: { "Content-Type": "application/json" },
      }));
    vi.stubGlobal("fetch", fetchMock);
    const service = new MuxVideoService(credentials);
    expect((await service.getUpload("upload/a")).data.status).toBe("asset_created");
    expect((await service.getAsset("asset-1")).data.playback_ids?.[0]?.id).toBe("play-1");
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.mux.com/video/v1/uploads/upload%2Fa");
    expect(fetchMock.mock.calls[1]?.[0]).toBe("https://api.mux.com/video/v1/assets/asset-1");
  });

  it("surfaces a bounded Mux API error when the provider rejects a request", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("provider unavailable", { status: 503 })));
    await expect(new MuxVideoService(credentials).getUpload("upload-3"))
      .rejects.toThrow("Mux API request failed (503): provider unavailable");
  });
});
