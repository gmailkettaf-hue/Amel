import { afterEach, describe, expect, it, vi } from "vitest";
import { onRequest as amal } from "../apps/amal/functions/api/[[path]]";
import { onRequest as core } from "../apps/core/functions/api/[[path]]";
import { onRequest as admin } from "../apps/admin/functions/api/[[path]]";
import { onRequest as advertising } from "../apps/advertising/functions/api/[[path]]";
import { onRequest as artisan } from "../apps/artisan/functions/api/[[path]]";
import { onRequest as customer } from "../apps/customer/functions/api/[[path]]";
import { onRequest as reels } from "../apps/reels/functions/api/[[path]]";
import { onRequest as community } from "../apps/community/functions/api/[[path]]";

type Handler = (context: { request: Request }) => Promise<Response>;
const proxies: Array<[string, Handler]> = [
  ["amal", amal],
  ["core", core],
  ["admin", admin],
  ["advertising", advertising],
  ["artisan", artisan],
  ["customer", customer],
  ["reels", reels],
  ["community", community],
];

afterEach(() => vi.unstubAllGlobals());

async function call(handler: Handler, hostname: string, pathname = "/api/v1/health") {
  const fetchMock = vi.fn(async (_request: Request) => new Response("ok"));
  vi.stubGlobal("fetch", fetchMock);
  const response = await handler({ request: new Request(`https://${hostname}${pathname}`) });
  return { response, fetchMock };
}

describe.each(proxies)("%s Pages API proxy", (_name, handler) => {
  it.each([
    ["amal-core.pages.dev", "https://amal-backend.wissal-algeria.workers.dev"],
    ["staging.amal-core.pages.dev", "https://amal-backend-staging.wissal-algeria.workers.dev"],
  ])("routes the approved host %s to its matching environment", async (hostname, target) => {
    const { response, fetchMock } = await call(handler, hostname);
    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect((fetchMock.mock.calls[0][0] as Request).url).toBe(target + "/api/v1/health");
  });

  it("rejects branch previews and unknown hosts without forwarding requests", async () => {
    const { response, fetchMock } = await call(handler, "ui-launcher.amal-core.pages.dev");
    expect(response.status).toBe(421);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("unified AMAL Community API routing", () => {
  it.each([
    ["amal-core.pages.dev", "https://amal-community-backend.wissal-algeria.workers.dev"],
    ["staging.amal-core.pages.dev", "https://amal-community-backend-staging.wissal-algeria.workers.dev"],
  ])("routes Community on %s to its matching environment", async (hostname, target) => {
    const { response, fetchMock } = await call(amal, hostname, "/api/v1/community/feed");
    expect(response.status).toBe(200);
    expect((fetchMock.mock.calls[0][0] as Request).url).toBe(target + "/api/v1/community/feed");
  });
});
