import { expect, test } from "@playwright/test";

test("artisan application directs sign-in to Core", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/أمال/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "مساحتك المهنية تبدأ هنا." })).toBeVisible();
  await expect(page.getByLabel("رقم الهاتف")).toHaveCount(0);
  await expect(page.getByLabel("كلمة المرور")).toHaveCount(0);
  await expect(page.getByLabel("رمز التحقق")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "المتابعة إلى تسجيل الدخول" })).toHaveAttribute("href", /returnTo=/);
  await expect(page.getByText(/Facebook/i)).toHaveCount(0);
});
