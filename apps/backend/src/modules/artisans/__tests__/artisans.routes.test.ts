import { beforeEach, describe, expect, it } from "vitest";
import { env } from "cloudflare:test";
import { app } from "../../../index";
import type { Env } from "../../../types";
import { signAccessToken } from "../../accounts/services/crypto";

const workerEnv: Env = { DB: env.DB, APP_ENV: "test", JWT_SECRET: "workers-vitest-test-secret-32-characters-minimum" };
const userId = "01ARZ3NDEKTSV4RRFFQ69G5FC2";

describe("Artisans routes", () => {
  let token = "";
  beforeEach(async () => {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM artisan_service_offerings"),
      env.DB.prepare("DELETE FROM artisan_profiles"),
      env.DB.prepare("DELETE FROM users WHERE id = ?").bind(userId),
      env.DB.prepare("INSERT INTO users (id, phone, display_name, status, created_at, updated_at) VALUES (?, ?, 'Artisan Test', 'active', 1, 1)").bind(userId, "+213551234568"),
      env.DB.prepare("INSERT INTO artisan_profiles (user_id, display_name, commune, created_at, updated_at) VALUES (?, 'Artisan Test', 'El Eulma', 1, 1)").bind(userId),
    ]);
    token = (await signAccessToken(userId, ["artisan"], workerEnv.JWT_SECRET)).token;
  });
  it("updates profile and rejects unpaired coordinates", async () => {
    const ok = await app.request("/api/v1/artisans/me", { method: "PATCH", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ bio: "Plumbing", yearsExperience: 8 }) }, workerEnv);
    expect(ok.status).toBe(200);
    const bad = await app.request("/api/v1/artisans/me", { method: "PATCH", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ latitude: 36.1 }) }, workerEnv);
    expect(bad.status).toBe(422);
  });
  it("enforces artisan role and validates offerings", async () => {
    const customer = (await signAccessToken(userId, ["customer"], workerEnv.JWT_SECRET)).token;
    const denied = await app.request("/api/v1/artisans/me", { headers: { Authorization: "Bearer " + customer } }, workerEnv);
    expect(denied.status).toBe(403);
    const invalid = await app.request("/api/v1/artisans/me/offerings", { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ categoryId: "bad", title: "x" }) }, workerEnv);
    expect(invalid.status).toBe(422);
  });
});