import { expect, test, type Page } from "@playwright/test";

const artisans = [
  { user_id: "artisan-1", offering_id: "offer-1", display_name: "أحمد بن صالح", title: "كهربائي", commune: "سطيف", bio: "خبرة في الكهرباء المنزلية", years_experience: 8, is_available: 1, is_showcase: 0, price_min: 1500, price_max: 3000 },
  { user_id: "artisan-2", offering_id: "offer-2", display_name: "سمير قادري", title: "سباك", commune: "العلمة", bio: null, years_experience: 5, is_available: 1, is_showcase: 0, price_min: 1000, price_max: null },
  { user_id: "artisan-3", offering_id: "offer-3", display_name: "ليلى مراد", title: "خياطة", commune: "سطيف", bio: null, years_experience: 4, is_available: 0, is_showcase: 0, price_min: null, price_max: null },
  { user_id: "artisan-4", offering_id: "offer-4", display_name: "عمر بوزيد", title: "نجار", commune: "عين أرنات", bio: null, years_experience: 11, is_available: 1, is_showcase: 1, price_min: 2500, price_max: null },
  { user_id: "artisan-5", offering_id: "offer-5", display_name: "نذير بوعلام", title: "دهان", commune: "سطيف", bio: null, years_experience: 6, is_available: 1, is_showcase: 0, price_min: 1200, price_max: null },
  { user_id: "artisan-6", offering_id: "offer-6", display_name: "مريم عيسى", title: "حلويات", commune: "العلمة", bio: null, years_experience: 3, is_available: 1, is_showcase: 0, price_min: 900, price_max: null },
  { user_id: "artisan-7", offering_id: "offer-7", display_name: "مراد شريف", title: "حداد", commune: "سطيف", bio: null, years_experience: 9, is_available: 1, is_showcase: 0, price_min: 1800, price_max: null },
  { user_id: "artisan-8", offering_id: "offer-8", display_name: "سفيان ناصر", title: "تكييف", commune: "عين أرنات", bio: null, years_experience: 7, is_available: 1, is_showcase: 0, price_min: 2000, price_max: null },
  { user_id: "artisan-9", offering_id: "offer-9", display_name: "مروان خليف", title: "تنظيف", commune: "سطيف", bio: null, years_experience: 6, is_available: 1, is_showcase: 0, price_min: 1200, price_max: null },
  { user_id: "artisan-10", offering_id: "offer-10", display_name: "سليم بوعزة", title: "بناء", commune: "العلمة", bio: null, years_experience: 10, is_available: 1, is_showcase: 0, price_min: 2500, price_max: null },
  { user_id: "artisan-11", offering_id: "offer-11", display_name: "ناصر زروقي", title: "ميكانيكي", commune: "سطيف", bio: null, years_experience: 12, is_available: 0, is_showcase: 0, price_min: 3000, price_max: null },
  { user_id: "artisan-12", offering_id: "offer-12", display_name: "آمال بن يحيى", title: "حلويات", commune: "عين أرنات", bio: null, years_experience: 4, is_available: 1, is_showcase: 0, price_min: 1000, price_max: null },
];

const customerSession = {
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

async function mockDirectory(page: Page, authenticated = false) {
  const requestedPaths: string[] = [];
  await page.route("**/api/v1/**", async route => {
    const url = new URL(route.request().url());
    const pathname = url.pathname.replace(/\/+$/, "");
    requestedPaths.push(pathname);
    if (pathname.startsWith("/api/v1/artisans")) console.log("AMAL_E2E_ARTISAN_API", route.request().method(), url.toString());
    if (url.pathname === "/api/v1/accounts/refresh") {
      await route.fulfill(authenticated
        ? { status: 200, contentType: "application/json", body: JSON.stringify(customerSession) }
        : { status: 401, contentType: "application/json", body: JSON.stringify({ message: "Unauthenticated" }) });
      return;
    }
    if (pathname.endsWith("/catalog/categories")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ categories: [{ id: "01J00000000000000000000000", nameAr: "كهرباء" }] }) });
      return;
    }
    if (pathname === "/api/v1/artisans") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ artisans, hasMore: false, nextOffset: artisans.length }) });
      return;
    }
    if (pathname.endsWith("/artisans/artisan-1/profile")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
        artisan: { user_id: "artisan-1", display_name: "أحمد بن صالح", bio: "حرفي متخصص في الكهرباء المنزلية.", commune: "سطيف", years_experience: 8, is_available: 1 },
        offerings: [{ offering_id: "offer-1", title: "تركيب وصيانة كهربائية", description: "خدمات منزلية", price_min: 1500, price_max: 3000 }],
      }) });
      return;
    }
    if (pathname.endsWith("/accounts/social/nonce")) {
      await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ nonce: "e2e-google-nonce-value-0123456789" }) });
      return;
    }
    const body = pathname.endsWith("/advertising/inventory")
      ? { items: [] }
      : { items: [], artisans: [], categories: [], requests: [], conversations: [], notifications: [], count: 0, nextCursor: null };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  return requestedPaths;
}

test("unified AMAL keeps customer and Reels navigation on one origin and one session", async ({ page }) => {
  const requestedPaths = await mockDirectory(page, true);
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "التنقل الرئيسي" })).toBeVisible();
  await expect(page.getByRole("button", { name: "خروج" })).toBeVisible();
  await page.getByRole("button", { name: "الطلبات" }).click();
  await expect(page.locator('[data-amal-workspace="customer"]')).toBeVisible();
  await expect(page).toHaveURL(/\/customer\/$/);

  await page.getByRole("link", { name: /Reels/ }).click();
  await expect(page.locator('[data-amal-workspace="reels"]')).toBeVisible();
  await expect(page).toHaveURL(/\/reels\/$/);
  expect(new URL(page.url()).origin).toBe("http://127.0.0.1:4179");
  expect(requestedPaths).not.toContain("/api/v1/accounts/handoff");
});

test("390px Android home matches the reference launcher layout", async ({ page }) => {
  await mockDirectory(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".android-artisan-grid")).toBeVisible();
  await page.screenshot({ path: "test-results/amal-home-390.png", fullPage: false });
  await expect(page.locator(".android-directory-heading")).toContainText("حرفيون من حولك");
  await expect(page.getByRole("button", { name: "ملف أحمد بن صالح، كهربائي" })).toBeVisible();
  await expect(page.locator(".android-search")).toBeVisible();
  await expect(page.locator(".android-dock")).toBeVisible();
  const columns = await page.locator(".android-artisan-grid").evaluate(element => getComputedStyle(element).gridTemplateColumns.split(" ").length);
  expect(columns).toBe(4);
});

test("artisan profile opens as a smooth glass detail sheet", async ({ page }) => {
  await mockDirectory(page);
  await page.goto("/");
  await page.getByRole("button", { name: "ملف أحمد بن صالح، كهربائي" }).click();
  await expect(page.getByRole("dialog", { name: "ملف الحرفي أحمد بن صالح" })).toBeVisible();
  await expect(page.getByText("حرفي متخصص في الكهرباء المنزلية.")).toBeVisible();
  await expect(page.getByText("تركيب وصيانة كهربائية")).toBeVisible();
});

test("sign-in is one glass dialog with the official Google button", async ({ page }) => {
  await mockDirectory(page);
  await page.route("https://accounts.google.com/gsi/client", route => route.fulfill({
    status: 200,
    contentType: "application/javascript",
    body: "window.google={accounts:{id:{initialize:function(){},renderButton:function(el){var b=document.createElement('button');b.textContent='Continue with Google';el.appendChild(b);}}}};",
  }));
  await page.goto("/");
  await page.getByRole("button", { name: "دخول" }).click();
  await expect(page.getByRole("dialog", { name: "تسجيل الدخول إلى أمال" })).toBeVisible();
  await expect(page.locator("section.email-password-auth")).toBeVisible();
  await expect(page.locator(".social-google-button button")).toHaveText("Continue with Google");
});
