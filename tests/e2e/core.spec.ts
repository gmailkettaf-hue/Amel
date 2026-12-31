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
  const signInButton = page.getByRole("button", { name: "تسجيل الدخول بالبريد الإلكتروني" });
  await expect(signInButton).toBeVisible();
  await expect(signInButton).toBeDisabled();
  await page.locator('section.email-password-auth input[name="email"]').fill("mobile-e2e@example.invalid");
  await page.locator('section.email-password-auth input[name="password"]').fill("not-a-real-password");
  await expect(signInButton).toBeEnabled();
});


test("email/password sign-in verifies Firebase and creates an Amal session", async ({ page }) => {
  const session = {
    accessToken: "e2e-access-token",
    tokenType: "Bearer",
    expiresIn: 900,
    user: {
      id: "01J00000000000000000000000",
      phone: null,
      displayName: "مستخدم اختبار",
      roles: ["customer"],
    },
  };

  await page.route("https://identitytoolkit.googleapis.com/v1/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/accounts:signInWithPassword")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ idToken: "firebase-e2e-id-token", email: "amal-e2e@example.invalid" }),
      });
      return;
    }
    if (path.endsWith("/accounts:lookup")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ users: [{ emailVerified: true }] }),
      });
      return;
    }
    await route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
  });

  await page.route("**/api/v1/accounts/firebase/session", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(session),
    });
  });

  await page.goto("/");
  const signInButton = page.getByRole("button", { name: "تسجيل الدخول بالبريد الإلكتروني" });
  await page.locator('section.email-password-auth input[name="email"]').fill("amal-e2e@example.invalid");
  await page.locator('section.email-password-auth input[name="password"]').fill("not-a-real-password");
  await expect(signInButton).toBeEnabled();
  await signInButton.click();

  await expect(page.getByRole("navigation", { name: "التطبيقات المتاحة لحسابك" })).toBeVisible();
  await expect(page.getByRole("link", { name: /العميل/ })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("amal.refresh.v1"))).toBeNull();
});


test("email/password sign-in reports network failures and re-enables the button", async ({ page }) => {
  await page.route("https://identitytoolkit.googleapis.com/v1/**", route => route.abort());
  await page.goto("/");
  const signInButton = page.getByRole("button", { name: "تسجيل الدخول بالبريد الإلكتروني" });
  await page.locator('section.email-password-auth input[name="email"]').fill("amal-e2e@example.invalid");
  await page.locator('section.email-password-auth input[name="password"]').fill("not-a-real-password");
  await expect(signInButton).toBeEnabled();
  await signInButton.click();

  await expect(page.getByRole("alert")).toContainText("تعذر الاتصال بخدمة تسجيل الدخول");
  await expect(signInButton).toBeEnabled();
});


test("Firebase public registration sends a verification email before any Amal session", async ({ page }) => {
  const verificationRequests: string[] = [];
  let sessionCalls = 0;
  await page.route("https://identitytoolkit.googleapis.com/v1/**", async route => {
    const path = new URL(route.request().url()).pathname;
    const body = route.request().postDataJSON() as { requestType?: string };
    if (path.endsWith("/accounts:signUp")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ idToken: "firebase-signup-token", localId: "firebase-new-user" }) });
      return;
    }
    if (path.endsWith("/accounts:update")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ idToken: "firebase-verified-profile-token" }) });
      return;
    }
    if (path.endsWith("/accounts:sendOobCode")) {
      verificationRequests.push(body.requestType ?? "");
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ email: "new-user@example.invalid" }) });
      return;
    }
    await route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
  });
  await page.route("**/api/v1/accounts/firebase/session", async route => {
    sessionCalls += 1;
    await route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "إنشاء حساب جديد" }).click();
  await page.getByLabel("الاسم الظاهر").fill("مستخدم جديد");
  await page.locator('section.email-password-auth input[name="email"]').fill("new-user@example.invalid");
  await page.locator('section.email-password-auth input[name="password"]').fill("a-strong-test-password");
  await page.getByRole("button", { name: "إنشاء حساب جديد" }).click();

  await expect(page.locator(".email-password-auth .success")).toContainText("تحقق من بريدك الإلكتروني");
  expect(verificationRequests).toEqual(["VERIFY_EMAIL"]);
  expect(sessionCalls).toBe(0);
  await expect(page.getByRole("button", { name: "تسجيل الدخول بالبريد الإلكتروني" })).toBeVisible();
});

test("Firebase password reset sends the PASSWORD_RESET email action", async ({ page }) => {
  let resetRequest = "";
  await page.route("https://identitytoolkit.googleapis.com/v1/**", async route => {
    const body = route.request().postDataJSON() as { requestType?: string };
    resetRequest = body.requestType ?? "";
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ email: "reset-user@example.invalid" }) });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "نسيت كلمة المرور؟" }).click();
  await page.locator('section.email-password-auth input[name="email"]').fill("reset-user@example.invalid");
  await page.getByRole("button", { name: "إرسال رابط الاستعادة" }).click();

  await expect(page.locator(".email-password-auth .success")).toContainText("أرسلنا رابط إعادة تعيين كلمة المرور");
  expect(resetRequest).toBe("PASSWORD_RESET");
});

test("Firebase refuses an unverified email before creating an Amal session", async ({ page }) => {
  let verificationRequest = "";
  let sessionCalls = 0;
  await page.route("https://identitytoolkit.googleapis.com/v1/**", async route => {
    const path = new URL(route.request().url()).pathname;
    const body = route.request().postDataJSON() as { requestType?: string };
    if (path.endsWith("/accounts:signInWithPassword")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ idToken: "firebase-unverified-token" }) });
      return;
    }
    if (path.endsWith("/accounts:lookup")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ users: [{ emailVerified: false }] }) });
      return;
    }
    if (path.endsWith("/accounts:sendOobCode")) {
      verificationRequest = body.requestType ?? "";
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
      return;
    }
    await route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
  });
  await page.route("**/api/v1/accounts/firebase/session", async route => {
    sessionCalls += 1;
    await route.fulfill({ status: 500, contentType: "application/json", body: "{}" });
  });

  await page.goto("/");
  await page.locator('section.email-password-auth input[name="email"]').fill("unverified@example.invalid");
  await page.locator('section.email-password-auth input[name="password"]').fill("a-strong-test-password");
  await page.getByRole("button", { name: "تسجيل الدخول بالبريد الإلكتروني" }).click();

  await expect(page.getByRole("alert")).toContainText("يجب تأكيد بريدك الإلكتروني أولاً");
  expect(verificationRequest).toBe("VERIFY_EMAIL");
  expect(sessionCalls).toBe(0);
});

async function mockUnifiedCustomerSession(page: import("@playwright/test").Page, roles = ["customer"]) {
  const session = {
    accessToken: "e2e-access-token",
    refreshToken: "e2e-refresh-token",
    tokenType: "Bearer",
    expiresIn: 900,
    user: {
      id: "01J00000000000000000000000",
      phone: null,
      displayName: "مستخدم اختبار",
      roles,
    },
  };

  await page.addInitScript(() => {
    localStorage.removeItem("amal.refresh.v1");
  });

  await page.route("**/api/v1/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "OPTIONS") {
      await route.fulfill({
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "Authorization, Content-Type, Idempotency-Key",
          "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
        },
      });
      return;
    }

    let body: Record<string, unknown> = {
      items: [], artisans: [], categories: [], notifications: [], conversations: [],
      requests: [], offers: [], results: [], unread: 0, count: 0, nextCursor: null,
    };
    if (url.pathname.endsWith("/api/v1/accounts/refresh")) body = session;
    else if (!request.headers().authorization) {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify({ message: "Unauthenticated" }),
      });
      return;
    }
    else if (url.pathname.endsWith("/requests") && request.method() === "POST") body = { id: "01J00000000000000000000001", status: "open" };
    else if (url.pathname.endsWith("/api/v1/advertising/inventory")) body = { items: [] };
    else if (url.pathname.includes("/artisans/") && url.pathname.endsWith("/profile")) {
      body = {
        artisan: {
          user_id: "01J00000000000000000000000",
          display_name: "أحمد بن صالح",
          bio: "حرفي تجريبي لاختبار المسارات العميقة.",
          commune: "العلمة",
          years_experience: 8,
          is_available: 1,
          is_showcase: 0,
        },
        offerings: [],
      };
    } else if (url.pathname.endsWith("/portfolio")) body = { items: [] };
    else if (url.pathname.endsWith("/count")) body = { count: 4 };
    else if (url.pathname.endsWith("/portfolio/likes/me")) body = { itemIds: [] };
    else if (url.pathname.endsWith("/reels/following")) body = { items: [] };
    else if (url.pathname.endsWith("/catalog/categories")) body = { categories: [{ id: "cat-1", nameAr: "كهرباء", nameFr: "Electricité" }] };
    else if (url.pathname.endsWith("/community/feed")) body = { items: [], nextCursor: null };
    else if (url.pathname.endsWith("/community/notifications")) body = { items: [], unread: 0 };

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify(body),
    });
  });
  await page.route("**/api/v1/catalog/categories", async route => {
    if (route.request().method() === "OPTIONS") { await route.fulfill({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" } }); return; }
    if (!route.request().headers().authorization) {
      await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ message: "Unauthenticated" }) });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ categories: [{ id: "cat-1", nameAr: "كهرباء", nameFr: "Electricité" }] }),
    });
  });
  await page.route("**/api/v1/artisans/*/profile", async route => {
    if (route.request().method() === "OPTIONS") { await route.fulfill({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" } }); return; }
    if (!route.request().headers().authorization) {
      await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ message: "Unauthenticated" }) });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        artisan: {
          user_id: "01J00000000000000000000000",
          display_name: "أحمد بن صالح",
          bio: "حرفي تجريبي لاختبار المسارات العميقة.",
          commune: "العلمة",
          years_experience: 8,
          is_available: 1,
          is_showcase: 0,
        },
        offerings: [],
      }),
    });
  });
  await page.route("**/api/v1/requests", async route => {
    if (route.request().method() === "OPTIONS") { await route.fulfill({ status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" } }); return; }
    if (route.request().method() !== "POST") { await route.continue(); return; }
    if (!route.request().headers().authorization) {
      await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ message: "Unauthenticated" }) });
      return;
    }
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ id: "01J00000000000000000000001", status: "open" }),
    });
  });

}

test("unified SPA preserves customer artisan deep links and browser history", async ({ page }) => {
  await mockUnifiedCustomerSession(page);
  page.on("console", message => console.log("[Core SPA browser]", message.type(), message.text()));
  page.on("pageerror", error => console.log("[Core SPA page error]", error.message));
  page.on("requestfailed", request => console.log("[Core SPA request failed]", request.url(), request.failure()?.errorText));
  page.on("response", response => {
    if (response.url().includes("/api/v1/artisans/")) console.log("[Core SPA artisan API]", response.status(), response.url());
  });
  await page.goto("/customer/artisans/01J00000000000000000000000");

  await expect(page.locator(".amal-workspace-content")).toHaveAttribute("data-amal-workspace", "customer");
  console.log("[Core SPA workspace text]", await page.locator(".amal-workspace-content").innerText());
  await expect(page.getByRole("heading", { name: "أحمد بن صالح" })).toBeVisible();
  await expect(page).toHaveURL(/\/customer\/artisans\/01J00000000000000000000000$/);

  const artisanNav = page.getByRole("link", { name: /الحرفي.*يتطلب حساب حرفي معتمد/ });
  const adminNav = page.getByRole("link", { name: /الإدارة.*يتطلب صلاحية إدارة/ });
  await expect(artisanNav).toHaveAttribute("aria-disabled", "true");
  await expect(adminNav).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByRole("link", { name: "الزبائن" })).toHaveAttribute("aria-current", "page");
  await artisanNav.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("يتطلب حساب حرفي معتمد");

  await page.getByRole("link", { name: "Reels" }).click();
  await expect(page.locator(".amal-workspace-content")).toHaveAttribute("data-amal-workspace", "reels");
  await expect(page).toHaveURL(/\/reels\/?$/);

  await page.getByRole("link", { name: "المنشورات" }).click();
  await expect(page.locator(".amal-workspace-content")).toHaveAttribute("data-amal-workspace", "community");
  await expect(page).toHaveURL(/\/community\/?$/);

  await page.goBack();
  await expect(page.locator(".amal-workspace-content")).toHaveAttribute("data-amal-workspace", "reels");
  await page.goBack();
  await expect(page.locator(".amal-workspace-content")).toHaveAttribute("data-amal-workspace", "customer");
  await expect(page.getByRole("heading", { name: "أحمد بن صالح" })).toBeVisible();
});

test("organization workspace creates a new organization for a signed-in account", async ({ page }) => {
  await mockUnifiedCustomerSession(page);
  let organizations: Array<{id:string;name:string;slug:string;status:string;role:string}> = [];
  await page.route("**/api/v1/organizations**", async route => {
    const request=route.request();
    const url=new URL(request.url());
    if(request.method()==="OPTIONS"){await route.fulfill({status:204,headers:{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Allow-Methods":"GET, POST, PATCH, DELETE, OPTIONS"}});return;}
    let body:unknown={items:[]},status=200;
    if(url.pathname==="/api/v1/organizations"&&request.method()==="GET")body={items:organizations};
    else if(url.pathname==="/api/v1/organizations"&&request.method()==="POST"){
      const input=request.postDataJSON() as {name:string;slug:string};
      const created={id:"01J00000000000000000000020",name:input.name,slug:input.slug,status:"active",role:"owner"};
      organizations=[created];body=created;status=201;
    } else if(url.pathname.endsWith("/members"))body={items:[]};
    else if(url.pathname.endsWith("/work-orders"))body={items:[]};
    else if(url.pathname.endsWith("/invoices"))body={items:[]};
    await route.fulfill({status,contentType:"application/json",headers:{"Access-Control-Allow-Origin":"*"},body:JSON.stringify(body)});
  });

  await page.goto("/organization/");
  await expect(page.getByRole("heading",{name:"ابدأ بإنشاء مؤسستك"})).toBeVisible();
  await page.getByLabel("اسم المؤسسة").fill("مؤسسة جديدة");
  await page.getByLabel("المعرّف المختصر").fill("new-company");
  await page.getByRole("button",{name:"إنشاء المؤسسة"}).click();
  await expect(page.getByRole("heading",{name:"مؤسسة جديدة"})).toBeVisible();
  await expect(page.locator(".org-role-chip")).toHaveText("مالك المؤسسة");
});

test("organization workspace loads inside the unified Core shell and creates a work order", async ({ page }) => {
  await mockUnifiedCustomerSession(page);
  const organizations = [{ id:"01J00000000000000000000010",name:"مؤسسة الاختبار",slug:"test-company",status:"active",role:"owner" }];
  const members = [{ user_id:"01J00000000000000000000000",display_name:"مدير الاختبار",role:"owner",status:"active",created_at:1 }];
  const workOrders: Array<Record<string,unknown>> = [];
  await page.route("**/api/v1/organizations**", async route => {
    const request=route.request();
    const url=new URL(request.url());
    if(request.method()==="OPTIONS"){await route.fulfill({status:204,headers:{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Allow-Methods":"GET, POST, PATCH, DELETE, OPTIONS"}});return;}
    let body:unknown={items:[]},status=200;
    if(url.pathname==="/api/v1/organizations"&&request.method()==="GET")body={items:organizations};
    else if(url.pathname.endsWith("/members"))body={items:members};
    else if(url.pathname.endsWith("/work-orders")&&request.method()==="GET")body={items:workOrders};
    else if(url.pathname.endsWith("/work-orders")&&request.method()==="POST"){
      const input=request.postDataJSON() as {title:string;description:string;priority:string};
      const created={id:"01J00000000000000000000011",reference:"WO-00000011",title:input.title,description:input.description,status:"open",priority:input.priority,created_at:2};
      workOrders.unshift(created);body=created;status=201;
    } else if(url.pathname.endsWith("/invoices"))body={items:[]};
    await route.fulfill({status,contentType:"application/json",headers:{"Access-Control-Allow-Origin":"*"},body:JSON.stringify(body)});
  });

  await page.goto("/organization/");
  await expect(page.locator(".amal-workspace-content")).toHaveAttribute("data-amal-workspace","organization");
  await expect(page.getByRole("heading",{name:"مساحة المؤسسات"})).toBeVisible();
  await expect(page.getByRole("heading",{name:"مؤسسة الاختبار"})).toBeVisible();
  await page.getByRole("button",{name:"أوامر العمل"}).click();
  await page.getByLabel("عنوان المهمة").fill("تجهيز موقع المؤسسة");
  await page.getByLabel("الوصف").fill("تجهيز الموقع قبل بدء التنفيذ.");
  await page.getByRole("button",{name:"إنشاء أمر عمل"}).click();
  await expect(page.getByRole("heading",{name:"تجهيز موقع المؤسسة"})).toBeVisible();
  await expect(page.getByRole("status")).toContainText("تم إنشاء أمر العمل");
});

test("unified SPA rejects direct links to workspaces without the required role", async ({ page }) => {
  await mockUnifiedCustomerSession(page, ["customer"]);
  await page.goto("/admin");
  await expect(page.locator(".amal-workspace-content")).toHaveCount(0);
  await expect(page.getByRole("alert")).toContainText("هذا الحساب لا يملك صلاحية فتح هذه المساحة");
});


test("customer service request draft survives reload and is scoped to the signed-in account", async ({ page }) => {
  await mockUnifiedCustomerSession(page);
  await page.goto("/customer/");
  await page.getByRole("navigation", { name: "التنقل الرئيسي" }).getByRole("button", { name: "طلب خدمة" }).click();

  const requestForm = page.locator(".request-card form");
  await expect(requestForm).toBeVisible();
  await requestForm.getByLabel("نوع الخدمة").selectOption("cat-1");
  await requestForm.getByLabel("عنوان الطلب").fill("إصلاح تسرب في المطبخ");
  await requestForm.getByLabel("التفاصيل").fill("يوجد تسرب ماء تحت حوض المطبخ ويحتاج إلى معاينة.");
  await requestForm.getByLabel("البلدية").fill("العلمة");
  await expect(requestForm.getByRole("status")).toContainText("تُحفظ مسودتك تلقائياً");

  await expect.poll(() => page.evaluate(() =>
    localStorage.getItem("amal.customer.request-draft.v1:01J00000000000000000000000"),
  )).toContain("إصلاح تسرب في المطبخ");

  await page.reload();
  await page.getByRole("navigation", { name: "التنقل الرئيسي" }).getByRole("button", { name: "طلب خدمة" }).click();
  const restoredForm = page.locator(".request-card form");
  await expect(restoredForm.getByLabel("نوع الخدمة")).toHaveValue("cat-1");
  await expect(restoredForm.getByLabel("عنوان الطلب")).toHaveValue("إصلاح تسرب في المطبخ");
  await expect(restoredForm.getByLabel("التفاصيل")).toHaveValue("يوجد تسرب ماء تحت حوض المطبخ ويحتاج إلى معاينة.");
  await expect(restoredForm.getByLabel("البلدية")).toHaveValue("العلمة");

  await restoredForm.getByRole("button", { name: "إرسال الطلب" }).click();
  await expect(page.getByText(/تم إرسال طلبك بنجاح/)).toBeVisible();
  await expect.poll(() => page.evaluate(() =>
    localStorage.getItem("amal.customer.request-draft.v1:01J00000000000000000000000"),
  )).toBeNull();
});


test("Core home explains restricted customer artisan and admin workspaces", async ({ page }) => {
  await mockUnifiedCustomerSession(page);
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "التطبيقات المتاحة لحسابك" })).toBeVisible();
  await expect(page.locator(".app-card-unavailable").filter({ hasText: "يتطلب حساب حرفي معتمد" })).toHaveAttribute("aria-disabled", "true");
  await expect(page.locator(".app-card-unavailable").filter({ hasText: "يتطلب صلاحية إدارة" })).toHaveAttribute("aria-disabled", "true");
  const appGrid = page.getByRole("navigation", { name: "التطبيقات المتاحة لحسابك" });
  await expect(appGrid.getByRole("link", { name: /العميل/ })).toHaveAttribute("href", "/customer/");
  await expect(appGrid.getByRole("link", { name: "Reels" })).toHaveAttribute("href", "/reels/");
  await expect(appGrid.getByRole("link", { name: "المنشورات" })).toHaveAttribute("href", "/community/");
  await expect(appGrid.getByRole("link", { name: "الإعلانات" })).toHaveAttribute("href", "/advertising/");
  await expect(appGrid.getByRole("link", { name: "المؤسسات" })).toHaveAttribute("href", "/organization/");
  await expect(page.getByRole("link", { name: /العميل/ })).toBeVisible();
});
