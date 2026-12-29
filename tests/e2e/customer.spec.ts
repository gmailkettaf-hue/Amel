import { expect, test } from "@playwright/test";

test("customer application boots in Arabic RTL", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/أمال/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: /المهارة المحلية/ })).toBeVisible();
  const navigation = page.getByRole("navigation", { name: "التنقل الرئيسي" });
  await navigation.getByRole("button", { name: "اكتشف" }).click();
  await expect(page.getByRole("heading", { name: "ابحث عن حرفي" })).toBeVisible();
  await navigation.getByRole("button", { name: "طلب خدمة" }).click();
  await expect(page.getByRole("heading", { name: "اشرح لنا ما تحتاجه" })).toBeVisible();
  await navigation.getByRole("button", { name: "حسابي" }).click();
  await expect(page.getByRole("heading", { name: "حسابك، وخدماتك في مكان واحد." })).toBeVisible();
});

test("customer can search and see artisan results by category and commune", async ({ page }) => {
  await page.route("**/api/v1/catalog/categories", async route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ categories: [{ id: "cat-1", nameAr: "كهرباء", nameFr: "Electricité" }] }) }));
  await page.route("**/api/v1/artisans?*", async route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get("limit") === "12") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ artisans: [] }) });
      return;
    }
    expect(url.searchParams.get("categoryId")).toBe("cat-1");
    expect(url.searchParams.get("commune")).toBe("العلمة");
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ artisans: [{
      user_id: "01J00000000000000000000000", display_name: "أحمد بن صالح", bio: "كهربائي معتمد",
      commune: "العلمة", years_experience: 8, offering_id: "01J00000000000000000000001",
      title: "تركيب وصيانة الكهرباء", description: "أعمال كهرباء منزلية", price_min: 2500, price_max: 8000,
    }] }) });
  });
  await page.goto("/");
  await page.getByRole("navigation", { name: "التنقل الرئيسي" }).getByRole("button", { name: "اكتشف" }).click();
  await page.getByLabel("الخدمة أو اسم الحرفي").fill("كهرباء");
  await page.getByLabel("البلدية").fill("العلمة");
  await page.locator("form.searchbar").getByLabel("التخصص").selectOption("cat-1");
  await page.getByRole("button", { name: "بحث" }).click();
  await expect(page.getByRole("heading", { name: "أحمد بن صالح" })).toBeVisible();
  await expect(page.getByText("تركيب وصيانة الكهرباء")).toBeVisible();
  await expect(page.getByText("العلمة", { exact: true }).first()).toBeVisible();
});

test("customer sign-in is redirected to the Core gateway", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("رقم الهاتف")).toHaveCount(0);
  await expect(page.getByLabel("كلمة المرور")).toHaveCount(0);
  await expect(page.getByLabel("رمز التحقق")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "المتابعة إلى تسجيل الدخول" })).toHaveAttribute("href", /returnTo=/);
  await expect(page.locator("section.social-auth")).toHaveCount(0);
  await expect(page.getByText(/Facebook/i)).toHaveCount(0);
});
