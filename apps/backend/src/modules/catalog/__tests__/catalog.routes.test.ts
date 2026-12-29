import { beforeEach, describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { ulid } from "ulid";
import { app } from "../../../index";
import type { Env } from "../../../types";
import { signAccessToken } from "../../accounts";

const workerEnv: Env = {
  DB: env.DB,
  APP_ENV: "test",
  JWT_SECRET: "workers-vitest-test-secret-32-characters-minimum",
  AUTH_PEPPER: "workers-vitest-test-pepper-32-characters-minimum",
};
const secret = workerEnv.JWT_SECRET;
const plumbingId = "01ARZ3NDEKTSV4RRFFQ69G5F01";

async function clearDynamicCatalogRows() {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM catalog_search_fts"),
    env.DB.prepare("DELETE FROM service_items WHERE slug LIKE 'test-%'"),
    env.DB.prepare("DELETE FROM service_categories WHERE slug LIKE 'test-%'"),
    env.DB.prepare("DELETE FROM _outbox"),
  ]);
}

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

describe("Catalog HTTP routes", () => {
  beforeEach(async () => {
    await clearDynamicCatalogRows();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM user_roles WHERE user_id IN (?, ?)").bind("01ARZ3NDEKTSV4RRFFQ69G5FAV", "01ARZ3NDEKTSV4RRFFQ69G5FAW"),
      env.DB.prepare("DELETE FROM sessions WHERE user_id IN (?, ?)").bind("01ARZ3NDEKTSV4RRFFQ69G5FAV", "01ARZ3NDEKTSV4RRFFQ69G5FAW"),
      env.DB.prepare("DELETE FROM users WHERE id IN (?, ?)").bind("01ARZ3NDEKTSV4RRFFQ69G5FAV", "01ARZ3NDEKTSV4RRFFQ69G5FAW"),
      env.DB.prepare("INSERT INTO users (id,phone,display_name,status,created_at,updated_at) VALUES (?,?,'Catalog Customer','active',1,1)").bind("01ARZ3NDEKTSV4RRFFQ69G5FAV", "+213550000041"),
      env.DB.prepare("INSERT INTO users (id,phone,display_name,status,created_at,updated_at) VALUES (?,?,'Catalog Admin','active',1,1)").bind("01ARZ3NDEKTSV4RRFFQ69G5FAW", "+213550000042"),
      env.DB.prepare("INSERT INTO user_roles (user_id,role,assigned_at) VALUES (?, 'customer', 1)").bind("01ARZ3NDEKTSV4RRFFQ69G5FAV"),
      env.DB.prepare("INSERT INTO user_roles (user_id,role,assigned_at) VALUES (?, 'admin', 1)").bind("01ARZ3NDEKTSV4RRFFQ69G5FAW"),
    ]);
  });

  it("serves bilingual categories, items and bounded search", async () => {
    const categories = await app.request("/api/v1/catalog/categories", undefined, workerEnv);
    expect(categories.status).toBe(200);
    expect((await categories.json() as { categories: unknown[] }).categories).toHaveLength(12);

    const category = await app.request("/api/v1/catalog/categories/plomberie", undefined, workerEnv);
    expect(category.status).toBe(200);
    expect((await category.json() as { items: unknown[] }).items).toHaveLength(2);

    const items = await app.request(`/api/v1/catalog/items?categoryId=${plumbingId}&limit=5`, undefined, workerEnv);
    expect(items.status).toBe(200);
    expect((await items.json() as { items: unknown[] }).items).toHaveLength(2);

    const search = await app.request("/api/v1/catalog/search?q=Plomberie&limit=10", undefined, workerEnv);
    expect(search.status).toBe(200);
    expect((await search.json() as { results: unknown[] }).results.length).toBeGreaterThan(0);

    const invalidSearch = await app.request("/api/v1/catalog/search?q=x", undefined, workerEnv);
    expect(invalidSearch.status).toBe(422);
    const missingCategory = await app.request("/api/v1/catalog/categories/not-found", undefined, workerEnv);
    expect(missingCategory.status).toBe(404);
    const invalidCategoryId = await app.request("/api/v1/catalog/items?categoryId=bad", undefined, workerEnv);
    expect(invalidCategoryId.status).toBe(422);
  });

  it("restricts catalog mutations to administrators and validates their inputs", async () => {
    const body = {
      nameAr: "قسم تجريبي",
      nameFr: "Catégorie test",
      slug: "test-category",
      sortOrder: 100,
      isActive: true,
    };
    const unauthorized = await jsonRequest("/api/v1/catalog/categories", "POST", body);
    expect(unauthorized.status).toBe(401);

    const now = Date.now();
    const customerSession = ulid();
    const adminSession = ulid();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, created_at, last_used_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(customerSession, "01ARZ3NDEKTSV4RRFFQ69G5FAV", "test-" + customerSession, now + 86_400_000, now, now, "127.0.0.1", "catalog-test"),
      env.DB.prepare("INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, created_at, last_used_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(adminSession, "01ARZ3NDEKTSV4RRFFQ69G5FAW", "test-" + adminSession, now + 86_400_000, now, now, "127.0.0.1", "catalog-test"),
    ]);
    const customer = await signAccessToken(
      "01ARZ3NDEKTSV4RRFFQ69G5FAV",
      ["customer"],
      secret,
      now,
      customerSession,
    );
    const forbidden = await jsonRequest("/api/v1/catalog/categories", "POST", body, customer.token);
    expect(forbidden.status).toBe(403);

    const admin = await signAccessToken(
      "01ARZ3NDEKTSV4RRFFQ69G5FAW",
      ["admin"],
      secret,
      now,
      adminSession,
    );
    const invalid = await jsonRequest("/api/v1/catalog/categories", "POST", {
      ...body,
      slug: "INVALID SLUG",
    }, admin.token);
    expect(invalid.status).toBe(422);

    const created = await jsonRequest("/api/v1/catalog/categories", "POST", body, admin.token);
    expect(created.status).toBe(201);
    const category = await created.json() as { id: string };

    const duplicate = await jsonRequest("/api/v1/catalog/categories", "POST", body, admin.token);
    expect(duplicate.status).toBe(409);

    const update = await jsonRequest(`/api/v1/catalog/categories/${category.id}`, "PATCH", {
      nameAr: "قسم محدث",
    }, admin.token);
    expect(update.status).toBe(204);

    const item = await jsonRequest("/api/v1/catalog/items", "POST", {
      categoryId: category.id,
      nameAr: "خدمة تجريبية",
      nameFr: "Service test",
      slug: "test-service-item",
      isActive: true,
      sortOrder: 1,
    }, admin.token);
    expect(item.status).toBe(201);
    const itemBody = await item.json() as { id: string };

    const itemUpdate = await jsonRequest(`/api/v1/catalog/items/${itemBody.id}`, "PATCH", {
      nameFr: "Service modifié",
    }, admin.token);
    expect(itemUpdate.status).toBe(204);

    const missingItem = await jsonRequest("/api/v1/catalog/items/01ARZ3NDEKTSV4RRFFQ69G5FAZ", "PATCH", {
      nameAr: "غير موجود",
    }, admin.token);
    expect(missingItem.status).toBe(404);

    const invalidId = await jsonRequest("/api/v1/catalog/categories/not-ulid", "PATCH", {
      nameAr: "غير صالح",
    }, admin.token);
    expect(invalidId.status).toBe(422);
  });
});
