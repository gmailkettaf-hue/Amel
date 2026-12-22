import { expect, test } from "@playwright/test";

test("Core presents the approved launcher and separate admin entry", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/أمال/);
  await expect(page.getByRole("heading", { name: "إلى أين تريد الذهاب؟" })).toBeVisible();

  const navigation = page.getByRole("navigation", { name: "تطبيقات أمال" });
  for (const href of ["/customer/", "/artisan/", "/reels/", "/advertising/"]) {
    await expect(navigation.locator("a").filter({ has: page.locator(`a[href="${href}"]`) })).toBeVisible();
  }

  await expect(page.getByRole("link", { name: /دخول الإدارة/ })).toHaveAttribute("href", "/admin/");
  await expect(page.getByText(/عند توفر حملة نشطة ستظهر في هذه المساحة/)).toBeVisible();
});

test("Core keeps the launcher usable on a mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "تطبيقات أمال" })).toBeVisible();
  await expect(page.getByRole("link", { name: /العميل/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Reels/ })).toBeVisible();
});
