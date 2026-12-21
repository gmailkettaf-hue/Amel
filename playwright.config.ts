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
  ],
  webServer: [
    {
      command: "pnpm --filter @amal/customer exec vite --host 127.0.0.1 --port 4173 --strictPort",
      url: "http://127.0.0.1:4173",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: "pnpm --filter @amal/artisan exec vite --host 127.0.0.1 --port 4174 --strictPort",
      url: "http://127.0.0.1:4174",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: "pnpm --filter @amal/admin exec vite --host 127.0.0.1 --port 4175 --strictPort",
      url: "http://127.0.0.1:4175",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
  ],
});
