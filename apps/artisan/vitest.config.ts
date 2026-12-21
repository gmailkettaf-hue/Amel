import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.tsx"],
    restoreMocks: true,
    clearMocks: true,
    coverage: {
      provider: "istanbul",
      include: ["src/App.tsx"],
      thresholds: { "src/App.tsx": 60 },
    },
  },
});
