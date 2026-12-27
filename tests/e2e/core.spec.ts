import { expect, test } from "@playwright/test";

test("Core is the only email and Google sign-in gateway", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/أمال/);
  await expect(page.getByRole("heading", { name: "مرحباً بك في أمال" })).toBeVisible();
  await expect(page.locator("section.email-password-auth")).toHaveAttribute("aria-label", "المصادقة بالبريد الإلكتروني");
  await expect(page.locator("section.social-auth")).toHaveAttribute("aria-label", "تسجيل الدخول");
  await expect(page.getByText(/Facebook/i)).toHaveCount(0);
  await expect(page.locator("button.social-facebook-button")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "التطبيقات المستقلة" })).toHaveCount(0);
  await expect(page.getByText(/ستظهر هنا الحملات الإعلانية بعد اعتمادها/)).toBeVisible();
});

test("Core keeps the sign-in gateway usable on a mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".auth-panel")).toBeVisible();
  await expect(page.locator("section.email-password-auth")).toBeVisible();
  await expect(page.getByRole("button", { name: "تسجيل الدخول بالبريد الإلكتروني" })).toBeVisible();
});
