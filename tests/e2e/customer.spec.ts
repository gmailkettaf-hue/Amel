import { expect, test } from "@playwright/test";

test("customer application boots in Arabic RTL", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/أمال/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: /خدمتك تبدأ من/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "ابحث عن حرفي" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "اشرح لنا ما تحتاجه" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "طلباتي والعروض" })).toBeVisible();
});

test("customer can search and see artisan results", async ({ page }) => {
  await page.route("**/api/v1/artisans?*", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        artisans: [{
          user_id: "01J00000000000000000000000",
          display_name: "أحمد بن صالح",
          bio: "كهربائي معتمد",
          commune: "العلمة",
          years_experience: 8,
          offering_id: "01J00000000000000000000001",
          title: "تركيب وصيانة الكهرباء",
          description: "أعمال كهرباء منزلية",
          price_min: 2500,
          price_max: 8000,
        }],
      }),
    });
  });
  await page.goto("/");
  await page.getByLabel("الخدمة أو اسم الحرفي").fill("كهرباء");
  await page.getByLabel("البلدية").fill("العلمة");
  await page.getByRole("button", { name: "بحث" }).click();
  await expect(page.getByRole("heading", { name: "أحمد بن صالح" })).toBeVisible();
  await expect(page.getByText("تركيب وصيانة الكهرباء")).toBeVisible();
  await expect(page.getByText("العلمة", { exact: true }).first()).toBeVisible();
});
