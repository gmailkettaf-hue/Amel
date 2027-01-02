import { beforeEach, describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { ulid } from "ulid";
import { app } from "../../../index";
import type { Env } from "../../../types";
import { signAccessToken } from "../../accounts";
import { createAdvertisingTrackingToken } from "../services/advertising-tracking-token.service";

const workerEnv: Env = {
  DB: env.DB,
  APP_ENV: "test",
  JWT_SECRET: "workers-vitest-test-secret-32-characters-minimum",
  AUTH_PEPPER: "workers-vitest-test-pepper-32-characters-minimum",
};

function jsonRequest(path: string, method: string, body: unknown, token?: string) {
  return app.request(path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  }, workerEnv);
}

describe("Advertising HTTP routes", () => {
  let ownerId = "";
  let otherId = "";
  let adminId = "";
  let noRoleId = "";
  let ownerToken = "";
  let otherToken = "";
  let adminToken = "";
  let campaignId = "";
  let creativeId = "";
  let uploadedAssetId = "";

  beforeEach(async () => {
    ownerId = ulid();
    otherId = ulid();
    adminId = ulid();
    noRoleId = ulid();
    uploadedAssetId = "asset-" + ownerId;
    campaignId = "";
    creativeId = "";
    await env.DB.batch([
      env.DB.prepare("DELETE FROM advertising_events"),
      env.DB.prepare("DELETE FROM advertising_event_rate_limits"),
      env.DB.prepare("DELETE FROM advertising_creatives"),
      env.DB.prepare("DELETE FROM advertising_campaigns"),
      env.DB.prepare("DELETE FROM advertising_media_assets"),
      env.DB.prepare("DELETE FROM user_roles WHERE user_id IN (?, ?, ?, ?)").bind(ownerId, otherId, adminId, noRoleId),
      env.DB.prepare("DELETE FROM users WHERE id IN (?, ?, ?, ?)").bind(ownerId, otherId, adminId, noRoleId),
      env.DB.prepare("INSERT INTO users (id,phone,display_name,status,phone_verified_at,created_at,updated_at) VALUES (?,?,'Owner test','active',1,1,1)").bind(ownerId, "+21355" + ownerId.slice(-8)),
      env.DB.prepare("INSERT INTO users (id,phone,display_name,status,phone_verified_at,created_at,updated_at) VALUES (?,?,'Other test','active',1,1,1)").bind(otherId, "+21355" + otherId.slice(-8)),
      env.DB.prepare("INSERT INTO users (id,phone,display_name,status,phone_verified_at,created_at,updated_at) VALUES (?,?,'Admin test','active',1,1,1)").bind(adminId, "+21355" + adminId.slice(-8)),
      env.DB.prepare("INSERT INTO users (id,phone,display_name,status,phone_verified_at,created_at,updated_at) VALUES (?,?,'No Role test','active',1,1,1)").bind(noRoleId, "+21355" + noRoleId.slice(-8)),
      env.DB.prepare("INSERT INTO user_roles (user_id,role,assigned_at) VALUES (?,'customer',1)").bind(ownerId),
      env.DB.prepare("INSERT INTO user_roles (user_id,role,assigned_at) VALUES (?,'customer',1)").bind(otherId),
      env.DB.prepare("INSERT INTO user_roles (user_id,role,assigned_at) VALUES (?,'admin',1)").bind(adminId),
    ]);
    await env.DB.prepare("INSERT INTO advertising_media_assets (id,owner_id,object_key,media_type,content_type,size_bytes,status,created_at,updated_at) VALUES (?,?,?, ?, ?, ?, ?, ?, ?)")
      .bind(uploadedAssetId, ownerId, "test/advertising/" + uploadedAssetId + ".png", "image", "image/png", 8, "ready", Date.now(), Date.now()).run();
    ownerToken = (await signAccessToken(ownerId, ["customer"], workerEnv.JWT_SECRET)).token;
    otherToken = (await signAccessToken(otherId, ["customer"], workerEnv.JWT_SECRET)).token;
    adminToken = (await signAccessToken(adminId, ["super_admin"], workerEnv.JWT_SECRET)).token;
  });

  async function createCampaign(owner = ownerId, status = "draft") {
    const id = ulid();
    const now = Date.now();
    await env.DB.prepare("INSERT INTO advertising_campaigns (id,owner_id,name,objective,budget_minor,starts_at,ends_at,status,created_at,updated_at) VALUES (?,?,?,'awareness',12000,?,?,?, ?,?)")
      .bind(id, owner, "Test campaign", now - 1000, now + 86_400_000, status, now, now).run();
    return id;
  }

  async function createCreative(campaign: string, owner = ownerId) {
    const id = ulid();
    const now = Date.now();
    await env.DB.prepare("INSERT INTO advertising_creatives (id,campaign_id,owner_id,title,asset_id,destination_url,status,created_at,updated_at) VALUES (?,?,?,'Test creative','asset-test','https://example.com','draft',?,?)")
      .bind(id, campaign, owner, now, now).run();
    return id;
  }

  it("fails closed when the R2 binding is unavailable", async () => {
    const response = await app.request("/api/v1/advertising/uploads", {
      method: "POST",
      headers: { Authorization: `Bearer ${ownerToken}`, "Content-Type": "image/png", "Content-Length": "8" },
      body: new Uint8Array([137,80,78,71,13,10,26,10]),
    }, workerEnv);
    expect(response.status).toBe(503);
  });
  it("allows owner and admin preview authorization but denies unrelated accounts", async () => {
    const ownerPreview = await app.request(`/api/v1/advertising/uploads/${uploadedAssetId}/preview`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    }, workerEnv);
    expect(ownerPreview.status).toBe(503);

    const adminPreview = await app.request(`/api/v1/advertising/uploads/${uploadedAssetId}/preview`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    }, workerEnv);
    expect(adminPreview.status).toBe(503);

    const foreignPreview = await app.request(`/api/v1/advertising/uploads/${uploadedAssetId}/preview`, {
      headers: { Authorization: `Bearer ${otherToken}` },
    }, workerEnv);
    expect(foreignPreview.status).toBe(403);
  });

  it("requires an authenticated advertiser and creates and lists owned campaigns", async () => {
    expect((await app.request("/api/v1/advertising/campaigns/me", undefined, workerEnv)).status).toBe(401);
    const forbiddenToken = (await signAccessToken(noRoleId, ["unknown"], workerEnv.JWT_SECRET)).token;
    expect((await jsonRequest("/api/v1/advertising/campaigns", "POST", {}, forbiddenToken)).status).toBe(403);

    const invalid = await jsonRequest("/api/v1/advertising/campaigns", "POST", {
      name: "x", objective: "unknown", budgetMinor: -1, startsAt: 100, endsAt: 100,
    }, ownerToken);
    expect(invalid.status).toBe(422);

    const now = Date.now();
    const created = await jsonRequest("/api/v1/advertising/campaigns", "POST", {
      name: "First campaign", objective: "awareness", budgetMinor: 5000,
      startsAt: now + 1000, endsAt: now + 86_400_000,
    }, ownerToken);
    expect(created.status).toBe(201);
    campaignId = (await created.json() as { id: string }).id;
    const list = await app.request("/api/v1/advertising/campaigns/me", {
      headers: { Authorization: `Bearer ${ownerToken}` },
    }, workerEnv);
    expect(list.status).toBe(200);
    expect((await list.json() as { campaigns: { id: string }[] }).campaigns.some(item => item.id === campaignId)).toBe(true);
  });

  it("enforces campaign ownership and creative state transitions", async () => {
    campaignId = await createCampaign();
    const foreign = await jsonRequest(`/api/v1/advertising/campaigns/${campaignId}/creatives`, "POST", {
      title: "Foreign creative", assetId: "asset-1", destinationUrl: "https://example.com",
    }, otherToken);
    expect(foreign.status).toBe(403);

    const badId = await jsonRequest("/api/v1/advertising/campaigns/not-ulid/creatives", "POST", {
      title: "Creative", assetId: "asset-1", destinationUrl: "https://example.com",
    }, ownerToken);
    expect(badId.status).toBe(422);

    const invalid = await jsonRequest(`/api/v1/advertising/campaigns/${campaignId}/creatives`, "POST", {
      title: "x", assetId: "", destinationUrl: "http://example.com",
    }, ownerToken);
    expect(invalid.status).toBe(422);

    const created = await jsonRequest(`/api/v1/advertising/campaigns/${campaignId}/creatives`, "POST", {
      title: "Creative one", assetId: uploadedAssetId, destinationUrl: "https://example.com/offer",
    }, ownerToken);
    expect(created.status).toBe(201);
    creativeId = (await created.json() as { id: string }).id;

    const listed = await app.request(`/api/v1/advertising/campaigns/${campaignId}/creatives`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    }, workerEnv);
    expect(listed.status).toBe(200);
    expect((await listed.json() as { creatives: { id: string }[] }).creatives[0]?.id).toBe(creativeId);

    const missing = await app.request("/api/v1/advertising/campaigns/01ARZ3NDEKTSV4RRFFQ69G5FAV/creatives", {
      headers: { Authorization: `Bearer ${ownerToken}` },
    }, workerEnv);
    expect(missing.status).toBe(404);

    const submit = await jsonRequest(`/api/v1/advertising/campaigns/${campaignId}/submit`, "POST", {}, ownerToken);
    expect(submit.status).toBe(200);
    expect((await submit.json() as { status: string }).status).toBe("pending_review");

    const locked = await jsonRequest(`/api/v1/advertising/campaigns/${campaignId}/creatives`, "POST", {
      title: "Second creative", assetId: "asset-2", destinationUrl: "https://example.com",
    }, ownerToken);
    expect(locked.status).toBe(409);
    expect((await jsonRequest(`/api/v1/advertising/campaigns/${campaignId}/submit`, "POST", {}, ownerToken)).status).toBe(409);
  });

  it("keeps a campaign draft when its creatives have mixed review states", async () => {
    campaignId = await createCampaign();
    const draftCreativeId = await createCreative(campaignId);
    const inconsistentCreativeId = await createCreative(campaignId);
    await env.DB.prepare("UPDATE advertising_creatives SET status='approved' WHERE id=?")
      .bind(inconsistentCreativeId).run();

    const submit = await jsonRequest(`/api/v1/advertising/campaigns/${campaignId}/submit`, "POST", {}, ownerToken);
    expect(submit.status).toBe(409);

    const campaign = await env.DB.prepare("SELECT status FROM advertising_campaigns WHERE id=?")
      .bind(campaignId).first<{ status: string }>();
    const creatives = await env.DB.prepare("SELECT id,status FROM advertising_creatives WHERE campaign_id=? ORDER BY id")
      .bind(campaignId).all<{ id: string; status: string }>();
    expect(campaign?.status).toBe("draft");
    expect(creatives.results).toEqual(expect.arrayContaining([
      { id: draftCreativeId, status: "draft" },
      { id: inconsistentCreativeId, status: "approved" },
    ]));
  });

  it("requires at least one creative and rejects inactive accounts", async () => {
    const emptyCampaign = await createCampaign();
    const submit = await jsonRequest(`/api/v1/advertising/campaigns/${emptyCampaign}/submit`, "POST", {}, ownerToken);
    expect(submit.status).toBe(400);

    await env.DB.prepare("UPDATE users SET status='suspended' WHERE id=?").bind(ownerId).run();
    const inactive = await jsonRequest("/api/v1/advertising/campaigns", "POST", {
      name: "Inactive campaign", objective: "traffic", budgetMinor: 0,
      startsAt: Date.now() + 1000, endsAt: Date.now() + 2000,
    }, ownerToken);
    expect(inactive.status).toBe(401);
  });

  it("lets admins review pending campaigns and prevents duplicate decisions", async () => {
    campaignId = await createCampaign();
    creativeId = await createCreative(campaignId);
    await env.DB.prepare("UPDATE advertising_campaigns SET status='pending_review' WHERE id=?").bind(campaignId).run();
    await env.DB.prepare("UPDATE advertising_creatives SET status='pending_review' WHERE id=?").bind(creativeId).run();

    expect((await app.request("/api/v1/advertising/admin/pending", {
      headers: { Authorization: `Bearer ${ownerToken}` },
    }, workerEnv)).status).toBe(403);

    const queue = await app.request("/api/v1/advertising/admin/pending", {
      headers: { Authorization: `Bearer ${adminToken}` },
    }, workerEnv);
    expect(queue.status).toBe(200);
    expect((await queue.json() as { campaigns: { id: string }[] }).campaigns.some(item => item.id === campaignId)).toBe(true);

    const invalid = await jsonRequest(`/api/v1/advertising/admin/campaigns/${campaignId}/review`, "PATCH", {
      decision: "maybe",
    }, adminToken);
    expect(invalid.status).toBe(422);

    const missing = await jsonRequest("/api/v1/advertising/admin/campaigns/01ARZ3NDEKTSV4RRFFQ69G5FAV/review", "PATCH", {
      decision: "approve",
    }, adminToken);
    expect(missing.status).toBe(404);

    const approved = await jsonRequest(`/api/v1/advertising/admin/campaigns/${campaignId}/review`, "PATCH", {
      decision: "approve",
    }, adminToken);
    expect(approved.status).toBe(200);
    expect((await approved.json() as { status: string }).status).toBe("approved");
    const audit = await env.DB.prepare("SELECT action,request_id FROM audit_events WHERE target_id=? AND action='advertising.campaign.reviewed'")
      .bind(campaignId).all<{ action: string; request_id: string }>();
    const adminAction = await env.DB.prepare("SELECT action FROM admin_actions_log WHERE target_id=? AND action='advertising.campaign.reviewed'")
      .bind(campaignId).all<{ action: string }>();
    const outboxEvent = await env.DB.prepare("SELECT event_type FROM _outbox WHERE aggregate_id=? AND event_type='Advertising.CampaignReviewed'")
      .bind(campaignId).all<{ event_type: string }>();
    expect(audit.results).toHaveLength(1);
    expect(audit.results[0]?.request_id).toBeTruthy();
    expect(adminAction.results).toHaveLength(1);
    expect(outboxEvent.results).toHaveLength(1);
    const approvedButNotActivated = await app.request("/api/v1/advertising/inventory?surface=core", undefined, workerEnv);
    expect((await approvedButNotActivated.json() as { items: { campaign_id: string }[] }).items.some(item => item.campaign_id === campaignId)).toBe(false);

    const duplicate = await jsonRequest(`/api/v1/advertising/admin/campaigns/${campaignId}/review`, "PATCH", {
      decision: "reject", note: "Too late",
    }, adminToken);
    expect(duplicate.status).toBe(409);
  });

  it("restricts customer requests and gives Admin exclusive creation, activation, pause and deletion", async () => {
    const now = Date.now();
    const request = await jsonRequest("/api/v1/advertising/campaigns", "POST", {
      name: "Customer request", objective: "awareness", budgetMinor: 0,
      startsAt: now + 1000, endsAt: now + 86_400_000,
    }, ownerToken);
    expect(request.status).toBe(201);

    const deniedCreate = await jsonRequest("/api/v1/advertising/admin/campaigns", "POST", {
      name: "Unauthorized", objective: "awareness", budgetMinor: 0,
      startsAt: now + 1000, endsAt: now + 86_400_000,
      title: "Ad", assetId: "asset-admin", destinationUrl: "https://example.com",
    }, ownerToken);
    expect(deniedCreate.status).toBe(403);

    const created = await jsonRequest("/api/v1/advertising/admin/campaigns", "POST", {
      name: "Admin campaign", objective: "traffic", budgetMinor: 0,
      startsAt: now - 1000, endsAt: now + 86_400_000,
      title: "Admin creative", assetId: "asset-admin", destinationUrl: "https://example.com/ad",
    }, adminToken);
    expect(created.status).toBe(201);
    const campaign = await created.json() as { id: string; activated: boolean };
    expect(campaign.activated).toBe(false);

    const notYetLive = await app.request("/api/v1/advertising/inventory?surface=core", undefined, workerEnv);
    expect((await notYetLive.json() as { items: { campaign_id: string }[] }).items.some(item => item.campaign_id === campaign.id)).toBe(false);

    const schedule = await jsonRequest("/api/v1/advertising/admin/campaigns/" + campaign.id + "/schedule", "PATCH", {
      startsAt: now - 2000, endsAt: now + 172_800_000,
    }, adminToken);
    expect(schedule.status).toBe(200);

    const activate = await jsonRequest("/api/v1/advertising/admin/campaigns/" + campaign.id + "/activate", "POST", {}, adminToken);
    expect(activate.status).toBe(200);
    const live = await app.request("/api/v1/advertising/inventory?surface=core", undefined, workerEnv);
    expect((await live.json() as { items: { campaign_id: string }[] }).items.some(item => item.campaign_id === campaign.id)).toBe(true);

    const deniedPause = await jsonRequest("/api/v1/advertising/admin/campaigns/" + campaign.id + "/pause", "POST", {}, ownerToken);
    expect(deniedPause.status).toBe(403);
    const pause = await jsonRequest("/api/v1/advertising/admin/campaigns/" + campaign.id + "/pause", "POST", {}, adminToken);
    expect(pause.status).toBe(200);
    const paused = await app.request("/api/v1/advertising/inventory?surface=core", undefined, workerEnv);
    expect((await paused.json() as { items: { campaign_id: string }[] }).items.some(item => item.campaign_id === campaign.id)).toBe(false);

    const remove = await jsonRequest("/api/v1/advertising/admin/campaigns/" + campaign.id, "DELETE", {}, adminToken);
    expect(remove.status).toBe(204);
  });

  it("serves surface-bound inventory tokens, records events and protects campaign reports", async () => {
    campaignId = await createCampaign();
    creativeId = await createCreative(campaignId);
    await env.DB.batch([
      env.DB.prepare("UPDATE advertising_campaigns SET status='approved',activated_at=? WHERE id=?").bind(Date.now(), campaignId),
      env.DB.prepare("UPDATE advertising_creatives SET status='approved' WHERE id=?").bind(creativeId),
    ]);

    const invalidSurface = await app.request("/api/v1/advertising/inventory?surface=unknown", undefined, workerEnv);
    expect(invalidSurface.status).toBe(422);

    const inventory = await app.request("/api/v1/advertising/inventory", undefined, workerEnv);
    expect(inventory.status).toBe(200);
    const coreItems = (await inventory.json() as { items: { creative_id: string; impressionToken: string; clickToken: string }[] }).items;
    const coreCreative = coreItems.find(item => item.creative_id === creativeId);
    expect(coreCreative).toBeDefined();

    const legacyEvent = await jsonRequest("/api/v1/advertising/events", "POST", {
      creativeId, event: "impression", surface: "core",
    });
    expect(legacyEvent.status).toBe(422);

    const missingToken = await createAdvertisingTrackingToken(workerEnv.JWT_SECRET, {
      creativeId: ulid(), event: "click", surface: "core",
    });
    const missingEvent = await jsonRequest("/api/v1/advertising/events", "POST", { trackingToken: missingToken });
    expect(missingEvent.status).toBe(404);

    const coreEvent = await jsonRequest("/api/v1/advertising/events", "POST", {
      trackingToken: coreCreative!.impressionToken,
    });
    expect(coreEvent.status).toBe(201);
    expect((await coreEvent.json() as { recorded: boolean }).recorded).toBe(true);

    const duplicateEvent = await jsonRequest("/api/v1/advertising/events", "POST", {
      trackingToken: coreCreative!.impressionToken,
    });
    expect(duplicateEvent.status).toBe(200);
    expect((await duplicateEvent.json() as { duplicate: boolean }).duplicate).toBe(true);

    const reelsInventory = await app.request("/api/v1/advertising/inventory?surface=reels", undefined, workerEnv);
    expect(reelsInventory.status).toBe(200);
    const reelsItems = (await reelsInventory.json() as { items: { creative_id: string; impressionToken: string; clickToken: string }[] }).items;
    const reelsCreative = reelsItems.find(item => item.creative_id === creativeId);
    expect(reelsCreative).toBeDefined();
    const reelsEvent = await jsonRequest("/api/v1/advertising/events", "POST", {
      trackingToken: reelsCreative!.impressionToken,
    });
    expect(reelsEvent.status).toBe(201);
    expect((await reelsEvent.json() as { recorded: boolean }).recorded).toBe(true);

    const report = await app.request(`/api/v1/advertising/campaigns/${campaignId}/report`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    }, workerEnv);
    expect(report.status).toBe(200);
    const reportEvents = (await report.json() as { events: { event_type: string; surface: string; total: number }[] }).events;
    expect(reportEvents.reduce((sum, item) => sum + item.total, 0)).toBe(2);
    expect(reportEvents.some(item => item.surface === "core" && item.event_type === "impression")).toBe(true);
    expect(reportEvents.some(item => item.surface === "reels" && item.event_type === "impression")).toBe(true);

    const foreignReport = await app.request(`/api/v1/advertising/campaigns/${campaignId}/report`, {
      headers: { Authorization: `Bearer ${otherToken}` },
    }, workerEnv);
    expect(foreignReport.status).toBe(403);

    const invalidReportId = await app.request("/api/v1/advertising/campaigns/bad/report", {
      headers: { Authorization: `Bearer ${ownerToken}` },
    }, workerEnv);
    expect(invalidReportId.status).toBe(422);
  });
});
