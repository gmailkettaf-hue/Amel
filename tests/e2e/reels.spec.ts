import { expect, test } from "@playwright/test";

test("Reels public feed is available without signing in", async ({ page }) => {
  await page.route("**/api/v1/reels/feed*", async route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ items: [{
      reel_id: "01J00000000000000000000000", publisher_id: "01J00000000000000000000001",
      publisher_type: "artisan", media_asset_id: "media-test-1", caption: "عمل حرفي تجريبي ظاهر للزوار",
      published_at: 1797850000, like_count: 4, view_count: 12, comment_count: 2,
    }], nextCursor: null }),
  }));
  await page.goto("/");
  await expect(page).toHaveTitle(/أمال Reels/);
  await expect(page.getByText("عمل حرفي تجريبي ظاهر للزوار")).toBeVisible();
  await expect(page.getByRole("button", { name: "دخول الحساب" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "تابع التفاعل مع المجتمع" })).toHaveCount(0);
});

test("Reels interaction requests authentication without legacy phone or password fields", async ({ page }) => {
  await page.route("**/api/v1/reels/feed*", async route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ items: [{
      reel_id: "01J00000000000000000000000", publisher_id: "01J00000000000000000000001",
      publisher_type: "artisan", media_asset_id: "media-test-1", caption: "تفاعل يتطلب حساباً",
      published_at: 1797850000, like_count: 0, view_count: 0, comment_count: 0,
    }], nextCursor: null }),
  }));
  await page.goto("/");
  await page.getByRole("button", { name: "تسجيل الإعجاب" }).click();
  await expect(page.getByRole("heading", { name: "تابع التفاعل مع المجتمع" })).toBeVisible();
  await expect(page.getByLabel("رقم الهاتف")).toHaveCount(0);
  await expect(page.getByLabel("كلمة المرور")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "المتابعة إلى تسجيل الدخول في Core" })).toHaveAttribute("href", /returnTo=/);
  await expect(page.locator("section.social-auth")).toHaveCount(0);
  await expect(page.getByText(/Facebook/i)).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveAttribute("aria-modal", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "تسجيل الإعجاب" })).toBeFocused();
});

test("Reels distinguishes an empty feed from a failed feed and retries successfully", async ({ page }) => {
  let keepFailing = true;
  let failedRequests = 0;
  let successfulRetries = 0;

  await page.route("**/api/v1/reels/feed*", async route => {
    if (keepFailing) {
      failedRequests += 1;
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ message: "feed temporarily unavailable" }),
      });
      return;
    }

    successfulRetries += 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ items: [], nextCursor: null }),
    });
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "تعذر تحميل المقاطع" })).toBeVisible();
  expect(failedRequests).toBeGreaterThan(0);

  keepFailing = false;
  await page.getByRole("button", { name: "إعادة المحاولة" }).click();
  await expect(page.getByRole("heading", { name: "البداية من هنا" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "تعذر تحميل المقاطع" })).toHaveCount(0);
  expect(successfulRetries).toBeGreaterThan(0);
});

test("mobile Reels feed uses full-height vertical snap paging", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/v1/reels/feed*", async route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      items: [1, 2].map(index => ({
        reel_id: `01J0000000000000000000000${index}`,
        publisher_id: "01J00000000000000000000001",
        publisher_type: "artisan",
        media_asset_id: `media-test-${index}`,
        caption: `مقطع تجريبي ${index}`,
        published_at: 1797850000 - index,
        like_count: 0,
        view_count: 0,
        comment_count: 0,
      })),
      nextCursor: null,
    }),
  }));

  await page.goto("/");
  const feed = page.locator(".feed");
  await expect(feed).toBeVisible();
  const metrics = await feed.evaluate(element => ({
    snap: getComputedStyle(element).scrollSnapType,
    overflowY: getComputedStyle(element).overflowY,
    height: element.getBoundingClientRect().height,
    firstCardHeight: element.querySelector(".reel-card")?.getBoundingClientRect().height ?? 0,
  }));
  expect(metrics.snap).toContain("mandatory");
  expect(metrics.snap).toContain("y");
  expect(metrics.overflowY).toBe("auto");
  expect(metrics.height).toBeGreaterThan(600);
  expect(metrics.firstCardHeight).toBeGreaterThan(600);

  await page.locator(".reel-card").nth(1).scrollIntoViewIfNeeded();
  await expect.poll(() => feed.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
});
