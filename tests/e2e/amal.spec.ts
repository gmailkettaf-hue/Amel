import { expect, test } from "@playwright/test";

test("unified AMAL keeps customer and Reels navigation on one origin and one session", async ({ page }) => {
  const session = {
    accessToken: "amal-unified-e2e-access",
    tokenType: "Bearer",
    expiresIn: 900,
    user: {
      id: "01J00000000000000000000000",
      phone: null,
      displayName: "مستخدم اختبار",
      roles: ["customer"],
    },
  };
  const requestedPaths: string[] = [];

  await page.route("**/api/v1/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    requestedPaths.push(url.pathname);
    if (url.pathname === "/api/v1/accounts/refresh") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(session) });
      return;
    }
    const body = url.pathname.endsWith("/advertising/inventory")
      ? { items: [] }
      : { items: [], artisans: [], categories: [], requests: [], conversations: [], notifications: [], count: 0, nextCursor: null };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });

  await page.goto("/");
  await expect(page.getByText("مستخدم اختبار")).toBeVisible();
  await page.getByRole("button", { name: "العميل" }).click();
  await expect(page.locator('[data-amal-workspace="customer"]')).toBeVisible();
  await expect(page).toHaveURL(/\/customer\/$/);

  await page.getByRole("link", { name: /Reels/ }).click();
  await expect(page.locator('[data-amal-workspace="reels"]')).toBeVisible();
  await expect(page).toHaveURL(/\/reels\/$/);
  expect(new URL(page.url()).origin).toBe("http://127.0.0.1:4179");
  expect(requestedPaths).not.toContain("/api/v1/accounts/handoff");
});
