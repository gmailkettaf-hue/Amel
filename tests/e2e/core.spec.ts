import { expect, test } from "@playwright/test";

async function signInAsAdmin(page: import("@playwright/test").Page) {
  await page.addInitScript(() => { localStorage.setItem("amal.refresh.v1", "core-admin-refresh"); localStorage.setItem("amal.core-gateway.v1", "1"); });
  await page.route("**/api/v1/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/accounts/refresh")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
        accessToken: "core-admin-access", refreshToken: "core-admin-refresh-rotated",
        tokenType: "Bearer", expiresIn: 900,
        user: { id: "core-admin", phone: null, displayName: "مشرف", roles: ["admin"] },
      }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) });
  });
}

test("Core presents only the applications allowed for an authenticated administrator", async ({ page }) => {
  await signInAsAdmin(page);
  await page.goto("/");
  await expect(page).toHaveTitle(/أمال/);
  await expect(page.getByRole("heading", { name: /كل ما تبحث عنه/ })).toBeVisible();

  const navigation = page.getByRole("navigation", { name: "التطبيقات المستقلة" });
  for (const href of ["/customer/", "/artisan/", "/reels/", "/advertising/"]) {
    await expect(navigation.locator(`a[href="${href}"]`)).toBeVisible();
  }

  await expect(page.getByRole("link", { name: "الإدارة" })).toHaveAttribute("href", "/admin/");
  await expect(page.getByText(/ستظهر هنا الحملات الإعلانية بعد اعتمادها/)).toBeVisible();
});

test("Core keeps the role-authorized launcher usable on a mobile viewport", async ({ page }) => {
  await signInAsAdmin(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "التطبيقات المستقلة" })).toBeVisible();
  await expect(page.getByRole("link", { name: /العميل/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Reels/ })).toBeVisible();
});
