import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.tsx"],
    restoreMocks: true,
    clearMocks: true,
    coverage: {
      provider: "istanbul",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.tsx"],
      reporter: ["text", "json", "json-summary", "lcov"],
      thresholds: {
        statements: 90,
        branches: 85,
        functions: 95,
        lines: 95,
      },
    },
  },
});
