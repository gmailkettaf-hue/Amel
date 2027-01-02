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

test("Core launcher opens customer and Reels workspaces on one origin and one session", async ({ page }) => {
  const requestedPaths = await mockApi(page, true);
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "التنقل بين تطبيقات أمال" })).toBeVisible();
  await page.getByRole("button", { name: "العميل" }).click();
  await expect(page).toHaveURL(/\/customer\/$/);
  await expect(page.locator('[data-amal-workspace="customer"]')).toBeVisible();

  await page.getByRole("link", { name: /Reels/ }).click();
  await expect(page).toHaveURL(/\/reels\/$/);
  await expect(page.locator('[data-amal-workspace="reels"]')).toBeVisible();
  expect(new URL(page.url()).origin).toBe("http://127.0.0.1:4179");
  expect(requestedPaths).not.toContain("/api/v1/accounts/handoff");
});

test("390px Core launcher keeps the workspace dock usable", async ({ page }) => {
  await mockApi(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "التنقل بين تطبيقات أمال" })).toBeVisible();
  await expect(page.getByRole("button", { name: "العميل" })).toBeVisible();
  await expect(page.getByRole("button", { name: "الحرفي" })).toBeVisible();
  await expect(page.getByRole("button", { name: "المؤسسات" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reels", exact: true })).toBeVisible();
  const dock = page.getByRole("navigation", { name: "التنقل بين تطبيقات أمال" });
  await expect(dock.getByRole("button")).toHaveCount(7);
  await expect(dock.getByRole("button", { name: "Reels" })).toBeVisible();
  await page.screenshot({ path: "test-results/amal-home-390.png", fullPage: false });
  const dockBounds = await dock.boundingBox();
  expect(dockBounds?.width).toBeGreaterThan(0);
  expect(dockBounds?.width).toBeLessThanOrEqual(390);
});

test("Core launcher keeps all seven workspace destinations available", async ({ page }) => {
  await mockApi(page);
  await page.goto("/");
  const dock = page.getByRole("navigation", { name: "التنقل بين تطبيقات أمال" });
  await expect(dock.getByRole("button")).toHaveCount(7);
  for (const name of ["العميل", "الحرفي", "المؤسسات", "Reels", "المنشورات", "الإعلانات", "الإدارة"]) {
    await expect(dock.getByRole("button", { name: new RegExp(name) })).toBeVisible();
  }
});

test("protected app opens one glass sign-in dialog with email and Google", async ({ page }) => {
  await mockApi(page);
  await page.route("https://accounts.google.com/gsi/client", route => route.fulfill({
    status: 200,
    contentType: "application/javascript",
    body: "window.google={accounts:{id:{initialize:function(){},renderButton:function(el){var b=document.createElement('button');b.textContent='Continue with Google';el.appendChild(b);}}}};",
  }));
  await page.goto("/");
  await page.getByRole("button", { name: "العميل" }).click();
  await expect(page.getByRole("dialog", { name: "تسجيل الدخول إلى أمال" })).toBeVisible();
  await expect(page.locator("section.email-password-auth")).toBeVisible();
  await expect(page.locator(".social-google-button button")).toHaveText("Continue with Google");
});
