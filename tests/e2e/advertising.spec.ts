import { expect, test } from "@playwright/test";

test("Advertising workspace boots in Arabic RTL with social account sign-in", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/أمال.*الإعلانات/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByText("مساحة الأعمال والإعلان")).toBeVisible();
  await expect(page.getByRole("heading", { name: /اجعل نشاطك/ })).toBeVisible();
  await expect(page.getByLabel("رقم الهاتف")).toHaveCount(0);
  await expect(page.getByLabel("كلمة المرور")).toHaveCount(0);
  await expect(page.locator("section.social-auth")).toHaveAttribute("aria-label", "تسجيل الدخول");
});

test("Advertising does not expose campaign data before authentication", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /اجعل نشاطك/ })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "قائمة الإعلانات" })).toHaveCount(0);
  await expect(page.getByText("لا توجد بيانات تجريبية أو معاملات مالية مفعّلة")).toHaveCount(0);
});
