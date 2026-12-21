import { expect, test } from "@playwright/test";

test("artisan application boots and exposes its sign-in flow in Arabic RTL", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/أمال/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "مساحتك المهنية تبدأ هنا." })).toBeVisible();
  await expect(page.getByLabel("رقم الهاتف")).toBeVisible();
  await expect(page.getByRole("button", { name: "تسجيل حرفي" })).toBeVisible();
});

test("artisan registration requests phone verification", async ({ page }) => {
  await page.route("**/api/v1/accounts/register", async route => {
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ challengeId: "test-challenge", debugCode: "000000" }),
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "تسجيل حرفي" }).click();
  await page.getByLabel("الاسم الكامل").fill("حرفي تجريبي");
  await page.getByLabel("رقم الهاتف").fill("0550000000");
  await page.getByLabel("كلمة المرور").fill("AmalTestPass123");
  await page.getByRole("button", { name: "إنشاء حساب حرفي" }).click();
  await expect(page.getByText("أدخل رمز التحقق لإكمال التسجيل.")).toBeVisible();
  await expect(page.getByText("رمز التجربة: 000000")).toBeVisible();
  await expect(page.getByLabel("رمز التحقق")).toBeVisible();
});
