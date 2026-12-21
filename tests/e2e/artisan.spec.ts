import { expect, test } from "@playwright/test";

test("artisan application boots and exposes its sign-in flow in Arabic RTL", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/أمال/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "مساحتك المهنية تبدأ هنا." })).toBeVisible();
  await expect(page.getByLabel("رقم الهاتف")).toBeVisible();
  await expect(page.getByRole("button", { name: "تسجيل حرفي" })).toBeVisible();
});
