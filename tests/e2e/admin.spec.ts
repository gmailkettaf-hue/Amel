import { expect, test } from "@playwright/test";

test("admin application directs unauthenticated users to Core sign-in", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/أمال/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "دخول المشرفين." })).toBeVisible();
  await expect(page.getByLabel("رقم الهاتف أو الإيميل")).toHaveCount(0);
  await expect(page.getByLabel("كلمة المرور")).toHaveCount(0);
  await expect(page.getByText("سجّل الدخول من أمال Core. صلاحيات الإدارة تُمنح حصراً من الخادم للحسابات المعتمدة.")).toBeVisible();
  await expect(page.getByRole("link", { name: "المتابعة إلى تسجيل الدخول" })).toHaveAttribute("href", /returnTo=/);
  await expect(page.getByText(/Facebook/i)).toHaveCount(0);
});

test("a restored admin session can review and resolve a report", async ({ page }) => {
  let reportStatus = "pending";
  const report = {
    id: "moderation-case-1",
    target_type: "artisan",
    target_id: "artisan-1",
    reporter_id: "customer-1",
    reason: "بيانات مهنية غير صحيحة",
    created_at: 1797850000,
    updated_at: 1797850000,
    status: reportStatus,
  };
  await page.addInitScript(() => { localStorage.removeItem("amal.refresh.v1"); localStorage.setItem("amal.core-gateway.v1", "1"); });
  await page.route("**/api/v1/**", async route => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path.endsWith("/accounts/refresh")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
        accessToken: "admin-test-access",
        tokenType: "Bearer", expiresIn: 900,
        user: { id: "admin-1", phone: null, displayName: "مشرف تجريبي", roles: ["admin"] },
      }) });
      return;
    }
    if (path.endsWith("/admin/moderation/moderation-case-1") && route.request().method() === "PATCH") {
      const payload = route.request().postDataJSON() as { status: string };
      expect(payload.status).toBe("resolved");
      reportStatus = payload.status;
      await route.fulfill({ status: 204 });
      return;
    }
    if (path.endsWith("/admin/moderation")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ cases: [{ ...report, status: reportStatus }] }) });
      return;
    }
    if (path.endsWith("/notifications")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ notifications: [] }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "مركز المتابعة والإشراف." })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("amal.refresh.v1"))).toBeNull();
  await page.locator(".dashboard-nav").getByRole("link", { name: "البلاغات" }).click();
  await expect(page.getByText("بيانات مهنية غير صحيحة")).toBeVisible();
  await page.getByLabel("بحث في البلاغات").fill("لا يوجد تطابق");
  await expect(page.getByText("لا توجد بلاغات في هذا التصنيف")).toBeVisible();
  await page.getByLabel("بحث في البلاغات").fill("بيانات مهنية");
  await expect(page.getByText("بيانات مهنية غير صحيحة")).toBeVisible();
  await page.getByRole("button", { name: "حلّ البلاغ" }).click();
  await expect(page.getByText("تم تحديث حالة البلاغ وتسجيل الإجراء.")).toBeVisible();
  await page.getByRole("button", { name: "المحلولة" }).click();
  await expect(page.getByText("resolved", { exact: true })).toBeVisible();
});
