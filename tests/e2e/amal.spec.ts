import { expect, test, type Page } from "@playwright/test";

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

async function mockApi(page: Page, authenticated = false): Promise<string[]> {
  const requestedPaths: string[] = [];
  await page.route("**/api/v1/**", async route => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/\/+$/, "");
    requestedPaths.push(path);
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204 });
      return;
    }
    if (path === "/api/v1/accounts/refresh") {
      await route.fulfill({
        status: authenticated ? 200 : 401,
        contentType: "application/json",
        body: JSON.stringify(authenticated ? customerSession : { message: "Unauthenticated" }),
      });
      return;
    }
    if (path === "/api/v1/accounts/social/nonce") {
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ nonce: "e2e-google-nonce-value-0123456789" }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ items: [], count: 0, nextCursor: null }),
    });
  });
  return requestedPaths;
}

test("Android home opens customer and Reels workspaces on one origin and one session", async ({ page }) => {
  const requestedPaths = await mockApi(page, true);
  await page.goto("/");
  await expect(page.locator(".android-home-grid")).toBeVisible();
  await page.getByRole("button", { name: "العميل" }).first().click();
  await expect(page).toHaveURL(/\/customer\/$/);
  await expect(page.locator('[data-amal-workspace="customer"]')).toBeVisible();

  await page.getByRole("link", { name: /Reels/ }).click();
  await expect(page).toHaveURL(/\/reels\/$/);
  await expect(page.locator('[data-amal-workspace="reels"]')).toBeVisible();
  expect(new URL(page.url()).origin).toBe("http://127.0.0.1:4179");
  expect(requestedPaths).not.toContain("/api/v1/accounts/handoff");
});

test("390px Android home matches the phone launcher structure", async ({ page }) => {
  await mockApi(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".android-home-grid")).toBeVisible();
  await expect(page.getByRole("button", { name: "العميل" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "الحرفي" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "المؤسسات" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reels" }).first()).toBeVisible();
  await expect(page.locator(".android-home-search")).toBeVisible();
  await expect(page.locator(".android-home-dock")).toBeVisible();
  await page.screenshot({ path: "test-results/amal-home-390.png", fullPage: false });
  const columns = await page.locator(".android-home-grid").evaluate(element =>
    getComputedStyle(element).gridTemplateColumns.split(" ").length,
  );
  expect(columns).toBe(4);
});

test("search filters Android app icons without changing workspace routes", async ({ page }) => {
  await mockApi(page);
  await page.goto("/");
  await page.getByRole("textbox", { name: "ابحث عن تطبيق" }).fill("إعلانات");
  await expect(page.locator(".android-home-grid").getByRole("button", { name: "الإعلانات" })).toBeVisible();
  await expect(page.locator(".android-home-grid").getByRole("button", { name: "المؤسسات" })).toHaveCount(0);
  await page.getByRole("button", { name: "مسح البحث" }).click();
  await expect(page.locator(".android-home-grid").getByRole("button", { name: "المؤسسات" })).toBeVisible();
});

test("protected app opens one glass sign-in dialog with email and Google", async ({ page }) => {
  await mockApi(page);
  await page.route("https://accounts.google.com/gsi/client", route => route.fulfill({
    status: 200,
    contentType: "application/javascript",
    body: "window.google={accounts:{id:{initialize:function(){},renderButton:function(el){var b=document.createElement('button');b.textContent='Continue with Google';el.appendChild(b);}}}};",
  }));
  await page.goto("/");
  await page.getByRole("button", { name: "العميل" }).first().click();
  await expect(page.getByRole("dialog", { name: "تسجيل الدخول إلى أمال" })).toBeVisible();
  await expect(page.locator("section.email-password-auth")).toBeVisible();
  await expect(page.locator(".social-google-button button")).toHaveText("Continue with Google");
});
