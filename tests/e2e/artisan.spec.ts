import { expect, test } from "@playwright/test";

test("artisan application boots in Arabic RTL with social authentication", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/أمال/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "مساحتك المهنية تبدأ هنا." })).toBeVisible();
  await expect(page.getByLabel("رقم الهاتف")).toHaveCount(0);
  await expect(page.getByLabel("كلمة المرور")).toHaveCount(0);
  await expect(page.getByLabel("رمز التحقق")).toHaveCount(0);
});
