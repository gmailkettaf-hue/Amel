import { defineConfig, devices } from "@playwright/test";

const chromium = { ...devices["Desktop Chrome"] };

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  reporter: "list",
  use: { trace: "retain-on-failure" },
  projects: [
    { name: "customer", testMatch: "**/customer.spec.ts", use: { ...chromium, baseURL: "http://127.0.0.1:4173" } },
    { name: "artisan", testMatch: "**/artisan.spec.ts", use: { ...chromium, baseURL: "http://127.0.0.1:4174" } },
    { name: "admin", testMatch: "**/admin.spec.ts", use: { ...chromium, baseURL: "http://127.0.0.1:4175" } },
    { name: "core", testMatch: "**/core.spec.ts", use: { ...chromium, baseURL: "http://127.0.0.1:4176" } },
    { name: "amal", testMatch: "**/amal.spec.ts", use: { ...chromium, baseURL: "http://127.0.0.1:4179" } },
    { name: "reels", testMatch: "**/reels.spec.ts", use: { ...chromium, baseURL: "http://127.0.0.1:4177" } },
    { name: "advertising", testMatch: "**/advertising.spec.ts", use: { ...chromium, baseURL: "http://127.0.0.1:4178" } },
  ],
  webServer: [
    {
      command: "pnpm --filter @amal/backend exec wrangler d1 migrations apply amal-dev --local && pnpm --filter @amal/backend exec wrangler dev --port 8787 --var JWT_SECRET:amal-e2e-jwt-secret-0123456789abcdef --var AUTH_PEPPER:amal-e2e-auth-pepper-0123456789abcdef",
      url: "http://127.0.0.1:8787/health",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: "VITE_CORE_APP_URL=http://127.0.0.1:4176/ pnpm --filter @amal/customer exec vite --host 127.0.0.1 --port 4173 --strictPort",
      url: "http://127.0.0.1:4173",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: "VITE_CORE_APP_URL=http://127.0.0.1:4176/ pnpm --filter @amal/artisan exec vite --host 127.0.0.1 --port 4174 --strictPort",
      url: "http://127.0.0.1:4174",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: "VITE_CORE_APP_URL=http://127.0.0.1:4176/ pnpm --filter @amal/admin exec vite --host 127.0.0.1 --port 4175 --strictPort",
      url: "http://127.0.0.1:4175",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: "VITE_FIREBASE_API_KEY=amal-e2e-firebase-key VITE_CUSTOMER_APP_URL=https://amal-customer.pages.dev VITE_ARTISAN_APP_URL=https://amal-artisan.pages.dev VITE_REELS_APP_URL=http://127.0.0.1:4177 VITE_COMMUNITY_APP_URL=https://amal-community.pages.dev VITE_ADVERTISING_APP_URL=https://amal-advertising.pages.dev VITE_ADMIN_APP_URL=https://amal-admin.pages.dev VITE_CORE_APP_URL=http://127.0.0.1:4176/ pnpm --filter @amal/core exec vite --host 127.0.0.1 --port 4176 --strictPort",
      url: "http://127.0.0.1:4176",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: "VITE_CORE_APP_URL=http://127.0.0.1:4179/ pnpm --filter @amal/amal exec vite --host 127.0.0.1 --port 4179 --strictPort",
      url: "http://127.0.0.1:4179",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: "VITE_CORE_APP_URL=http://127.0.0.1:4176/ pnpm --filter @amal/reels exec vite --host 127.0.0.1 --port 4177 --strictPort",
      url: "http://127.0.0.1:4177",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: "VITE_CORE_APP_URL=http://127.0.0.1:4176/ pnpm --filter @amal/advertising exec vite --host 127.0.0.1 --port 4178 --strictPort",
      url: "http://127.0.0.1:4178",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
  ],
});
