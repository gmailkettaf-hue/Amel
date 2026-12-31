import { expect, test } from "@playwright/test";

test("Advertising workspace directs sign-in to Core", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/أمال.*الإعلانات/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByText("بوابة الدخول الموحدة")).toBeVisible();
  await expect(page.getByRole("heading", { name: "طلبات الإعلانات المحلية." })).toBeVisible();
  await expect(page.getByLabel("رقم الهاتف")).toHaveCount(0);
  await expect(page.getByLabel("كلمة المرور")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "المتابعة إلى تسجيل الدخول في Core" })).toHaveAttribute("href", /returnTo=/);
  await expect(page.locator("section.social-auth")).toHaveCount(0);
  await expect(page.getByText(/Facebook/i)).toHaveCount(0);
});

test("Advertising does not expose campaign data before authentication", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "طلبات الإعلانات المحلية." })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "قائمة الإعلانات" })).toHaveCount(0);
  await expect(page.getByText("لا توجد بيانات تجريبية أو معاملات مالية مفعّلة")).toHaveCount(0);
});


test("an authenticated advertiser can create an ad request draft", async ({ page }) => {
  let campaignCreated = false;
  await page.addInitScript(() => { localStorage.removeItem("amal.refresh.v1"); localStorage.setItem("amal.core-gateway.v1", "1"); });
  await page.route("**/api/v1/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;

    if (path.endsWith("/accounts/refresh")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          accessToken: "advertiser-test-access",
          tokenType: "Bearer",
          expiresIn: 900,
          user: { id: "advertiser-1", phone: null, displayName: "معلن تجريبي", roles: ["customer"] },
        }),
      });
      return;
    }

    if (path.endsWith("/advertising/campaigns") && request.method() === "POST") {
      const payload = request.postDataJSON() as { name: string; objective: string; budgetMinor: number; startsAt: number; endsAt: number };
      expect(payload.name).toBe("حملة سطيف");
      expect(payload.objective).toBe("awareness");
      expect(payload.budgetMinor).toBe(250000);
      expect(payload.endsAt).toBeGreaterThan(payload.startsAt);
      campaignCreated = true;
      await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ id: "campaign-1" }) });
      return;
    }

    if (path.endsWith("/advertising/campaigns/me")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          campaigns: campaignCreated ? [{
            id: "campaign-1", name: "حملة سطيف", objective: "awareness",
            budget_minor: 250000, starts_at: 1798801200000, ends_at: 1798887600000,
            status: "draft", created_at: 1798714800000,
          }] : [],
        }),
      });
      return;
    }

    if (path.endsWith("/advertising/campaigns/campaign-1/report")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ campaignId: "campaign-1", events: [] }) });
      return;
    }

    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "نظرة عامة" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("amal.refresh.v1"))).toBeNull();
  await page.getByRole("button", { name: "طلبات الإعلانات" }).click();
  await page.getByLabel("اسم الحملة").fill("حملة سطيف");
  await page.getByLabel("الميزانية المخططة (دج)").fill("2500");
  await page.getByLabel("تاريخ البداية").fill("2027-01-01T10:00");
  await page.getByLabel("تاريخ النهاية").fill("2027-01-02T10:00");
  await page.getByRole("button", { name: "إنشاء طلب الإعلان" }).click();

  await expect(page.getByRole("status").filter({ hasText: "تم إنشاء طلب الإعلان كمسودة." })).toBeVisible();
  await expect(page.getByRole("cell", { name: "حملة سطيف" })).toBeVisible();
  expect(campaignCreated).toBe(true);
});
