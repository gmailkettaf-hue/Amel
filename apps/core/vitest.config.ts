import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    restoreMocks: true,
    clearMocks: true,
    coverage: {
      provider: "v8",
      include: ["src/use*.ts"],
      reporter: ["text", "json", "json-summary", "lcov"],
      thresholds: { statements: 65, branches: 55, functions: 65, lines: 65 },
    },
  },
});
