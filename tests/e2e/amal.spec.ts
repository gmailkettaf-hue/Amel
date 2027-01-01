import { expect, test } from "@playwright/test";

test("unified AMAL keeps customer and Reels navigation on one origin and one session", async ({ page }) => {
  const session = {
    accessToken: "amal-unified-e2e-access",
    tokenType: "Bearer",
    expiresIn: 900,
    user: {
      id: "01J00000000000000000000000",
      phone: null,
      displayName: "مستخدم اختبار",
      roles: ["customer"],
    },
  };
  const requestedPaths: string[] = [];

  await page.route("**/api/v1/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    requestedPaths.push(url.pathname);
    if (url.pathname === "/api/v1/accounts/refresh") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(session) });
      return;
    }
    const body = url.pathname.endsWith("/advertising/inventory")
      ? { items: [] }
      : { items: [], artisans: [], categories: [], requests: [], conversations: [], notifications: [], count: 0, nextCursor: null };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: /اعثر على الحرفي المناسب/ })).toBeVisible();
  await page.getByRole("button", { name: "الطلبات" }).click();
  await expect(page.locator('[data-amal-workspace="customer"]')).toBeVisible();
  await expect(page).toHaveURL(/\/customer\/$/);

  await page.getByRole("link", { name: /Reels/ }).click();
  await expect(page.locator('[data-amal-workspace="reels"]')).toBeVisible();
  await expect(page).toHaveURL(/\/reels\/$/);
  expect(new URL(page.url()).origin).toBe("http://127.0.0.1:4179");
  expect(requestedPaths).not.toContain("/api/v1/accounts/handoff");
});

test("captures the artisan-first home at 390px for visual approval", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const artisans = [
    { user_id: "artisan-1", offering_id: "offer-1", display_name: "أحمد بن صالح", title: "كهربائي", commune: "سطيف", bio: "خبرة في الكهرباء", years_experience: 8, is_available: 1, is_showcase: 0, price_min: 1500, price_max: 3000 },
    { user_id: "artisan-2", offering_id: "offer-2", display_name: "سمير قادري", title: "سباك", commune: "العلمة", bio: null, years_experience: 5, is_available: 1, is_showcase: 0, price_min: 1000, price_max: null },
    { user_id: "artisan-3", offering_id: "offer-3", display_name: "ليلى مراد", title: "خياطة", commune: "سطيف", bio: null, years_experience: 4, is_available: 0, is_showcase: 0, price_min: null, price_max: null },
    { user_id: "artisan-4", offering_id: "offer-4", display_name: "عمر بوزيد", title: "نجار", commune: "عين أرنات", bio: null, years_experience: 11, is_available: 1, is_showcase: 1, price_min: 2500, price_max: null },
    { user_id: "artisan-5", offering_id: "offer-5", display_name: "نذير بوعلام", title: "دهان", commune: "سطيف", bio: null, years_experience: 6, is_available: 1, is_showcase: 0, price_min: 1200, price_max: null },
    { user_id: "artisan-6", offering_id: "offer-6", display_name: "مريم عيسى", title: "حلويات", commune: "العلمة", bio: null, years_experience: 3, is_available: 1, is_showcase: 0, price_min: 900, price_max: null },
    { user_id: "artisan-7", offering_id: "offer-7", display_name: "مراد شريف", title: "حداد", commune: "سطيف", bio: null, years_experience: 9, is_available: 1, is_showcase: 0, price_min: 1800, price_max: null },
    { user_id: "artisan-8", offering_id: "offer-8", display_name: "سفيان ناصر", title: "تكييف", commune: "عين أرنات", bio: null, years_experience: 7, is_available: 1, is_showcase: 0, price_min: 2000, price_max: null },
  ];

  await page.route("**/api/v1/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/accounts/refresh")) {
      await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ message: "Unauthenticated" }) });
      return;
    }
    if (url.pathname.endsWith("/advertising/inventory")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) });
      return;
    }
    if (url.pathname.endsWith("/catalog/categories")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ categories: [{ id: "01J00000000000000000000000", nameAr: "كهرباء" }] }) });
      return;
    }
    if (url.pathname === "/api/v1/artisans") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ artisans }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [], artisans: [], categories: [] }) });
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: /اعثر على الحرفي المناسب/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "ملف أحمد بن صالح، كهربائي" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "التنقل الرئيسي" })).toBeVisible();
  await page.screenshot({ path: "test-results/amal-home-390.png", fullPage: true });
});
